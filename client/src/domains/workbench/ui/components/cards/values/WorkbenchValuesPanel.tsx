import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { withGreekLetters, normalizeMaterialKey } from '@odysseus/shared-schemas';
import { Plus } from 'lucide-react';

import { Button, PanelEmptyState } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useCellKeyboard } from '../../../../hooks/useCellKeyboard';
import { useMaterialKnowledge } from '../../../../hooks/useMaterialKnowledge';
import { useStableActions } from '../../../../hooks/useStableActions';
import { useStructuralSharing } from '../../../../hooks/useStructuralSharing';
import { useProtocolData, useWorkbenchData } from '../../../../hooks/useWorkbenchSlice';
import { useLabMemoryStore } from '../../../../stores/labMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { nameKey } from '../../../../utils/formulas/boardCalculation';
import { nameUsage, usageSummary, usageTitle } from '../../../../utils/formulas/nameUsage';
import { displayValue } from '../../../../utils/formulas/quantities';
import { UNSORTED_GROUP, materialGroup } from '../../../../utils/materials/materialCatalog';
import { materialCreator } from '../../../../utils/materials/materialItems';
import { materialsById } from '../../../../utils/materials/materialLookup';
import { plateNameOffers } from '../../../../utils/materials/plateNameOffers';
import { labwareTitleOf } from '../../../../utils/plateMap/plateMapTabs';
import { acceptStepReadings, readStepReadings } from '../../../../utils/steps/stepReadings';
import {
  isTermUnsaid,
  looseKindChoices,
  setLooseTerm,
  termWord,
} from '../../../../utils/terms/savedTerms';
import { TOTAL_WELL_VOLUME, VOLUME_PER_WELL } from '../../../../utils/terms/termList';
import { isAssaySetting, unitMismatch } from '../../../../utils/terms/termLookup';
import { removePlateRow, type PlateValueRow } from '../../../../utils/values/plateValueRows';
import {
  addRoutedValue,
  addSuggestedValue,
  addValueLines,
  addValueRow,
  moveValueToRow,
  removeMaterialValue,
  removeValue,
  removeValueRow,
  renameValue,
  renameValueRow,
  valuesInRow,
  setValueAmount,
  setValueUnit,
  type ValueRowTarget,
} from '../../../../utils/values/valueEdits';
import { columnUnit, fillBlanks, fillTargets, slotRoute } from '../../../../utils/values/valueFill';
import { ASSAY_SETUP_TITLE, GENERAL, joinValueName } from '../../../../utils/values/valueNames';
import { neededForText, valueNeeds } from '../../../../utils/values/valueNeeds';
import {
  routeValueLine,
  routedValueGuess,
  rowValueGuess,
} from '../../../../utils/values/valueRouting';
import { writeValueSource, writeValueSourceUnit } from '../../../../utils/values/valueSources';
import { valueSuggestions } from '../../../../utils/values/valueSuggestions';
import {
  buildValueTable,
  cellSource,
  type ValueCell,
  type ValueTableColumn,
  type ValueTableGroup,
  type ValueTableRow,
} from '../../../../utils/values/valueTable';
import { ADD_ICON } from '../../board/addIconClass';
import { CARD_ICONS } from '../../board/cardIcons';
import { WorkbenchMaterialPlateNamesSection } from '../materials/WorkbenchMaterialPlateNamesSection';
import { WorkbenchMaterialSection } from '../materials/WorkbenchMaterialSection';

import { WorkbenchValueAddField } from './WorkbenchValueAddField';
import { WorkbenchValueGroupTable } from './WorkbenchValueGroupTable';
import {
  WorkbenchValueItem,
  type GeneralValueActions,
  type ValueItemField,
  type ValueLanding,
  type ValueMoveTarget,
  type ValueRowData,
} from './WorkbenchValueItem';
import { WorkbenchValueNeededRow } from './WorkbenchValueNeededRow';
import { WorkbenchValueReadingsSection } from './WorkbenchValueReadingsSection';
import { WorkbenchValueSection } from './WorkbenchValueSection';
import { WorkbenchValueUnsortedList } from './WorkbenchValueUnsortedList';

import type { ValueCellView } from './WorkbenchValueCell';
import type { ValueColumnActions } from './WorkbenchValueHeaderRow';
import type { FillOffer, ValueRowActions } from './WorkbenchValueTableRow';
import type { ValueSuggestion } from '../../../../utils/values/valueSuggestions';
import type { PlateMap, Protocol } from '@odysseus/shared-schemas';

interface GeneralEdit {
  itemId: string;
  cell: ValueItemField;
  isInSetup?: boolean;
}

interface ColumnPlace {
  groupKey: string;
  columnKey: string;
}

const TITLE_INPUT =
  'type-name text-label-md font-semibold text-foreground placeholder:text-muted-foreground';

function plateRemovalMessage(row: PlateValueRow): string {
  const { source } = row;
  if (source.kind === 'count') {
    return `Clear "${source.count.subject}" from the plate? Its ${source.count.count} wells keep anything else in them.`;
  }
  const { subject, value, unit, source: from } = source.amount;
  const wells = from.keys.length === 1 ? 'well' : `${from.keys.length} wells`;
  return `Remove ${displayValue(value, unit)} of ${subject} from its ${wells}?`;
}

function sourceLines(cell: ValueCell, plateMaps: readonly PlateMap[]): string[] {
  const source = cellSource(cell);
  const card = labwareTitleOf(plateMaps, source?.kind === 'plate' ? source.row.plateId : undefined);
  if (cell.origin === 'worked') return [];
  if (source?.kind === 'recipe') return ['Changing it here changes the recipe in Materials'];
  if (source?.kind === 'series') return ['Changing it here changes the dilution'];
  if (!cell.isEditable) return [`Counted from ${card}`];
  if (cell.origin === 'plate') return [`Changing it here changes ${card}`];
  if (cell.origin === 'materials') return ['Changing it here changes Materials'];
  return [];
}

const cellsOf = (group: ValueTableGroup) => group.rows.flatMap(row => row.cells);

const editableCellIds = (group: ValueTableGroup) =>
  group.rows.flatMap(row =>
    group.columns.flatMap(column =>
      row.cells
        .filter(cell => cell.columnKey === column.key)
        .filter(cell => cell.isEditable && cell.linkedTo.kind !== 'need')
        .map(cell => cell.id)
    )
  );

const neededNoteOf = (neededFor: readonly string[]) =>
  neededFor.length ? neededForText(neededFor) : '';

const typedItemIds = (cells: readonly ValueCell[]) =>
  cells.flatMap(cell => {
    const source = cellSource(cell);
    return source?.kind === 'item' && cell.origin === 'typed' ? [source.itemId] : [];
  });

function cellViewOf(
  cell: ValueCell,
  used: string,
  isNamed: boolean,
  isNameTaken: boolean,
  plateMaps: readonly PlateMap[]
): ValueCellView {
  const usageLine = usageTitle(used);
  const neededNote = neededNoteOf(cell.neededFor);
  const mismatch = cell.value.trim() ? unitMismatch(cell.label, cell.unit) : undefined;
  return {
    name: cell.fullName,
    value: cell.value,
    unit: cell.unit,
    units: cell.units,
    hoverLines: [
      cell.fullName,
      ...(isNamed ? [usageLine] : []),
      ...(neededNote ? [neededNote] : []),
      ...(cell.note ? [cell.note] : []),
      ...(mismatch ? [mismatch] : []),
      ...sourceLines(cell, plateMaps),
    ],
    isNeeded: !!neededNote,
    isEditable: cell.isEditable,
    canRemove: cell.canRemove,
    isNameTaken,
    isUsed: !!used || !isNamed,
    isWorked: cell.origin === 'worked',
    workedValue: cell.workedValue ?? '',
    isMismatched: !!cell.isMismatched,
  };
}

const columnSuggestion = (group: ValueTableGroup, column: ValueTableColumn): ValueSuggestion => ({
  kind: 'value',
  name: column.label,
  value: '',
  unit: columnUnit(group, column.key),
  label: column.label,
});

export function WorkbenchValuesPanel() {
  const protocol = useProtocolData();
  const board = useWorkbenchStore(state => state.board);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const activePageId = useWorkbenchStore(state => state.activePageId);
  const memory = useLabMemoryStore(state => state.memory);
  const [generalEdit, setGeneralEdit] = useState<GeneralEdit>();
  const [editingCellId, setEditingCellId] = useState<string>();
  const [editingNameRowId, setEditingNameRowId] = useState<string>();
  const [columnEdit, setColumnEdit] = useState<ColumnPlace>();
  const [columnFill, setColumnFill] = useState<ColumnPlace>();
  const [fillOfferCellId, setFillOfferCellId] = useState<string>();
  const [addingRowId, setAddingRowId] = useState<string>();
  const [removingPlateRow, setRemovingPlateRow] = useState<PlateValueRow>();
  const landingRef = useRef<ValueLanding>();
  const { onKeyDown } = useCellKeyboard();

  useEffect(() => {
    landingRef.current = undefined;
  });

  const materials = useMemo(() => materialsById(protocol.materials.items), [protocol]);
  const plateOffers = useWorkbenchData(state => plateNameOffers(state.protocol));
  const needs = useMemo(() => valueNeeds(protocol, board), [protocol, board]);
  const groups = useStructuralSharing(
    useMemo(
      () =>
        buildValueTable(protocol, {
          materials,
          board,
          needs,
          unsortedNames: plateOffers.map(offer => offer.name),
        }),
      [protocol, materials, board, needs, plateOffers]
    )
  );
  const generalNeeds = useMemo(
    () =>
      needs.flatMap(need =>
        need.kind === 'absent' && need.routed.destination.kind === 'general' ? [need] : []
      ),
    [needs]
  );
  const blankNeeds = useMemo(
    () =>
      new Map(
        needs.flatMap(need => (need.kind === 'blank' ? [[need.id, need.neededFor] as const] : []))
      ),
    [needs]
  );
  const generalItems = useMemo(
    () =>
      valuesInRow(protocol.values, GENERAL).flatMap(item =>
        'materialField' in item ? [] : [item]
      ),
    [protocol.values]
  );
  const usageIds = useMemo(
    () => [
      ...generalItems.map(item => item.id),
      ...groups.flatMap(group => cellsOf(group).map(cell => cell.nameId)),
    ],
    [generalItems, groups]
  );
  const usageEntries = useWorkbenchData(state =>
    [...nameUsage(state.protocol, state.board, usageIds)].map(
      ([id, use]) => [id, usageSummary(use)] as const
    )
  );
  const usage = useMemo(() => new Map(usageEntries), [usageEntries]);
  const readings = useWorkbenchData(state => readStepReadings(state.protocol, state.board).values);
  const readingMaterials = useMemo(
    () => readings.flatMap(reading => (reading.material ? [reading.material] : [])),
    [readings]
  );
  const known = useMaterialKnowledge(readingMaterials);
  const namedIds = useMemo(
    () => new Set([...board.names.values()].map(entry => entry.id)),
    [board]
  );

  const usageText = useCallback((nameId: string) => usage.get(nameId) ?? '', [usage]);
  const viewsByRow = useStructuralSharing(
    useMemo(
      () =>
        Object.fromEntries(
          groups.flatMap(group =>
            group.rows.map(row => [
              row.id,
              Object.fromEntries(
                row.cells.map(cell => [
                  cell.id,
                  cellViewOf(
                    cell,
                    usageText(cell.nameId),
                    namedIds.has(cell.nameId),
                    board.takenNameIds.has(cell.nameId) || board.takenKindIds.has(cell.nameId),
                    protocol.plateMaps
                  ),
                ])
              ),
            ])
          )
        ),
      [groups, usageText, namedIds, board.takenNameIds, board.takenKindIds, protocol.plateMaps]
    )
  );
  const generalRows = useStructuralSharing(
    useMemo(
      () =>
        generalItems.map(
          (item): ValueRowData => ({
            id: item.id,
            label: item.name,
            fullName: item.name,
            value: item.value,
            unit: item.unit,
            isNameTaken: board.takenNameIds.has(item.id),
            usage: usageText(item.id),
            neededNote: item.value.trim() ? '' : neededNoteOf(blankNeeds.get(item.id) ?? []),
            term: item.term,
            kindTag: item.term && isTermUnsaid(item) ? termWord(item.term) : '',
            kindNote:
              item.term && board.takenKindIds.has(item.id)
                ? `Another value is also ${termWord(item.term)}; the math waits until one changes`
                : '',
            kindChoices: looseKindChoices(protocol, item.id),
          })
        ),
      [generalItems, usageText, board.takenNameIds, board.takenKindIds, blankNeeds, protocol]
    )
  );
  const [setupRows, unsortedRows] = useMemo(() => {
    const settingIds = new Set(
      generalItems.filter(item => isAssaySetting(item.term?.key)).map(item => item.id)
    );
    const isInSetup = (row: ValueRowData) =>
      generalEdit?.itemId === row.id && generalEdit.isInSetup !== undefined
        ? generalEdit.isInSetup
        : settingIds.has(row.id);
    return [generalRows.filter(isInSetup), generalRows.filter(row => !isInSetup(row))];
  }, [generalItems, generalRows, generalEdit]);
  const moveTargetsByKey = useMemo(
    () =>
      new Map(
        groups.flatMap(group =>
          group.rows.flatMap((row): Array<[string, ValueMoveTarget & ValueRowTarget]> => {
            if (row.isSubRow) return [];
            const label = row.shownName || row.name;
            if (row.material) {
              return [
                [row.id, { key: row.id, label, kind: 'material', materialId: row.material.id }],
              ];
            }
            return row.valueRow && 'mixName' in row.valueRow
              ? [[row.id, { key: row.id, label, kind: 'row', valueRowId: row.valueRow.id }]]
              : [];
          })
        )
      ),
    [groups]
  );
  const moveTargets = useMemo(() => [...moveTargetsByKey.values()], [moveTargetsByKey]);
  const isInSetupNow = (itemId: string) => setupRows.some(row => row.id === itemId);

  const edit = (mutate: (draft: Protocol) => void) => updateProtocol(mutate);

  const groupOfRow = (rowId: string) =>
    groups.find(candidate => candidate.rows.some(({ id }) => id === rowId));

  const fillOffer = useMemo(() => {
    if (!fillOfferCellId) return undefined;
    for (const group of groups) {
      const cell = cellsOf(group).find(candidate => candidate.id === fillOfferCellId);
      if (!cell) continue;
      const targets = cell.value.trim() ? fillTargets(group, cell.columnKey, cell.unit) : [];
      return targets.length ? { cell, targets } : undefined;
    }
    return undefined;
  }, [fillOfferCellId, groups]);
  const shownFillOffer: FillOffer | undefined = fillOffer && {
    cellId: fillOffer.cell.id,
    count: fillOffer.targets.length,
  };

  const setGeneralTitle = (title: string) =>
    edit(draft => {
      draft.values.assaySetupTitle = title;
    });

  const remove = (mutate: (draft: Protocol) => void) => {
    edit(mutate);
    setGeneralEdit(undefined);
    setEditingCellId(undefined);
  };

  const addToRow = (
    row: ValueTableRow,
    change: (draft: Protocol, valueRowId: string) => string | undefined
  ) => {
    let valueRowId: string | undefined;
    let added: string | undefined;
    edit(draft => {
      valueRowId =
        row.valueRow?.id ?? (row.material ? addValueRow(draft, row.material.id) : undefined);
      if (valueRowId) added = change(draft, valueRowId);
    });
    return { valueRowId, added };
  };

  const rowSuggestions = (group: ValueTableGroup, row: ValueTableRow): ValueSuggestion[] => {
    const fromColumns = group.columns
      .filter(column => row.addableColumns.includes(column.key))
      .map(column => columnSuggestion(group, column));
    const usual = valueSuggestions(protocol, row);
    const seen = new Set(fromColumns.map(suggestion => normalizeMaterialKey(suggestion.label)));
    return [
      ...fromColumns,
      ...usual.filter(
        ({ label }) =>
          !seen.has(normalizeMaterialKey(label)) &&
          !board.names.has(nameKey(joinValueName(row.name, label)))
      ),
    ];
  };

  const editCell = (cellId: string | undefined) => {
    setFillOfferCellId(cellId === undefined ? editingCellId : undefined);
    setEditingCellId(cellId);
  };

  const rowActions = useStableActions<ValueRowActions>({
    onEditCell: editCell,
    onMoveEdit: (cellId, step) => {
      const order = groups.map(editableCellIds).find(cellIds => cellIds.includes(cellId)) ?? [];
      const next = order[order.indexOf(cellId) + step];
      if (next) editCell(next);
      return !!next;
    },
    onEditName: rowId => setEditingNameRowId(rowId),
    onRename: (row, name) => {
      const { valueRow } = row;
      if (valueRow) edit(draft => renameValueRow(draft, valueRow.id, name));
    },
    onToggleAdd: rowId => setAddingRowId(current => (current === rowId ? undefined : rowId)),
    onFillColumn: (row, column) => {
      const group = groupOfRow(row.id);
      if (!group) return;
      let added: string | undefined;
      edit(draft => {
        added = addRoutedValue(draft, slotRoute(group, row, column));
      });
      setEditingCellId(added);
    },
    onAddNeeded: (row, cell) => {
      const group = groupOfRow(row.id);
      if (!group || cell.linkedTo.kind !== 'need') return;
      const { routed } = cell.linkedTo;
      const unit = columnUnit(group, cell.columnKey);
      let added: string | undefined;
      edit(draft => {
        added = addRoutedValue(draft, { ...routed, line: { ...routed.line, unit } });
      });
      setEditingCellId(added);
    },
    onFillOthers: () => {
      if (!fillOffer) return;
      const { cell, targets } = fillOffer;
      edit(draft => fillBlanks(draft, targets, cell.value, cell.unit));
      setFillOfferCellId(undefined);
    },
    onValueChange: (cell, value) => {
      const source = cellSource(cell);
      if (source) edit(draft => writeValueSource(draft, source, value));
    },
    onUnitChange: (cell, unit) => {
      const source = cellSource(cell);
      if (source) edit(draft => writeValueSourceUnit(draft, source, unit));
    },
    onRemoveCell: cell => {
      const source = cellSource(cell);
      if (source?.kind === 'item') {
        remove(draft => removeValue(draft, source.itemId));
      } else if (source?.kind === 'material') {
        remove(draft => removeMaterialValue(draft, source.materialId, source.field));
      } else if (source?.kind === 'plate') {
        setEditingCellId(undefined);
        setRemovingPlateRow(source.row);
      }
    },
    onRemoveRow: row => {
      const { valueRow } = row;
      if (valueRow) remove(draft => removeValueRow(draft, valueRow.id));
    },
  });

  const columnActions = useStableActions<ValueColumnActions>({
    onEditColumn: (groupKey, column) =>
      setColumnEdit(column && { groupKey, columnKey: column.key }),
    onRenameColumn: (groupKey, column, name) => {
      const group = groups.find(candidate => candidate.key === groupKey);
      if (!group) return;
      const itemIds = typedItemIds(cellsOf(group).filter(cell => cell.columnKey === column.key));
      edit(draft => {
        for (const itemId of itemIds) renameValue(draft, itemId, name);
      });
    },
    onStartFill: (groupKey, column) => setColumnFill(column && { groupKey, columnKey: column.key }),
    onFillBlanks: (groupKey, column, value, unit) => {
      const group = groups.find(candidate => candidate.key === groupKey);
      setColumnFill(undefined);
      if (!group) return;
      edit(draft => fillBlanks(draft, fillTargets(group, column.key, unit), value, unit));
    },
  });

  const renderAdder = (group: ValueTableGroup, row: ValueTableRow) => (
    <WorkbenchValueAddField
      placeholder={`Add to ${row.shownName || 'this mix'}: ${VOLUME_PER_WELL.word} 50 µL`}
      guessFor={text => rowValueGuess(text, row.name, board.names)}
      suggestions={rowSuggestions(group, row)}
      isFocusedOnMount
      onAddLines={lines => {
        const { valueRowId, added } = addToRow(row, (draft, id) => addValueLines(draft, lines, id));
        setAddingRowId(valueRowId);
        if (added) setEditingCellId(added);
      }}
      onSuggest={suggestion => {
        const { added } = addToRow(row, (draft, valueRowId) =>
          addSuggestedValue(draft, valueRowId, suggestion)
        );
        setAddingRowId(undefined);
        setEditingCellId(added);
      }}
      onClose={() => setAddingRowId(undefined)}
    />
  );

  const generalActions = useStableActions<GeneralValueActions>({
    onEdit: (itemId, cell) =>
      setGeneralEdit(cell ? { itemId, cell, isInSetup: isInSetupNow(itemId) } : undefined),
    onMoveEdit: (itemId, cell, step) => {
      const cells = [...setupRows, ...unsortedRows].flatMap(row =>
        (['name', 'value'] as const).map(next => ({ itemId: row.id, cell: next }))
      );
      const at = cells.findIndex(
        candidate => candidate.itemId === itemId && candidate.cell === cell
      );
      const next = cells[at + step];
      if (next) setGeneralEdit({ ...next, isInSetup: isInSetupNow(next.itemId) });
      return !!next;
    },
    onMove: (itemId, targetKey) => {
      const target = moveTargetsByKey.get(targetKey);
      if (!target) return;
      setGeneralEdit(undefined);
      landingRef.current = { itemId, place: 'value' };
      edit(draft => moveValueToRow(draft, itemId, target));
    },
    onRename: (itemId, name) => edit(draft => renameValue(draft, itemId, name)),
    onValueChange: (itemId, value) => edit(draft => setValueAmount(draft, itemId, value)),
    onUnitChange: (itemId, unit) => edit(draft => setValueUnit(draft, itemId, unit)),
    onRemove: itemId => remove(draft => removeValue(draft, itemId)),
    onKind: (itemId, term) => {
      if (isAssaySetting(term?.key) !== isInSetupNow(itemId))
        landingRef.current = { itemId, place: 'kind' };
      edit(draft => setLooseTerm(draft, itemId, term));
    },
  });

  const hasUnsortedGroup = groups.some(group => group.key === UNSORTED_GROUP);
  const unsortedList = unsortedRows.length > 0 && (
    <WorkbenchValueUnsortedList
      rows={unsortedRows}
      editing={generalEdit}
      actions={generalActions}
      landingRef={landingRef}
      moveTargets={moveTargets}
    />
  );

  return (
    <div role="presentation" className="px-2 pb-3 pt-1" onKeyDown={onKeyDown}>
      <div className="mb-6 px-2 pt-2">
        <WorkbenchValueAddField
          variant="bar"
          placeholder={`e.g. ${TOTAL_WELL_VOLUME.word} 80 µL, or paste a list`}
          guessFor={text => {
            const routed = routeValueLine(protocol, text);
            return routed && routedValueGuess(routed, board.names);
          }}
          onAddLines={lines => {
            const routed = lines.flatMap(line => routeValueLine(protocol, line) ?? []);
            let added: string | undefined;
            edit(draft => {
              for (const value of routed) added = addRoutedValue(draft, value);
            });
            const [only] = routed;
            if (routed.length !== 1 || only.line.value || !added) return;
            if (only.destination.kind === 'general')
              setGeneralEdit({ itemId: added, cell: 'value' });
            else setEditingCellId(added);
          }}
        />
      </div>
      {plateOffers.length > 0 && (
        <div className="mb-6 px-2">
          <WorkbenchMaterialPlateNamesSection offers={plateOffers} />
        </div>
      )}
      <WorkbenchValueSection
        title={
          groups.length > 0 || unsortedRows.length > 0 ? (
            <span className="inline-edit">
              <input
                value={protocol.values.assaySetupTitle ?? ASSAY_SETUP_TITLE}
                placeholder="Name this row"
                aria-label="Row name"
                spellCheck={false}
                className={`${TITLE_INPUT} uppercase`}
                onChange={event => setGeneralTitle(event.target.value)}
                onBlur={event => {
                  const converted = withGreekLetters(event.target.value);
                  if (converted !== event.target.value) setGeneralTitle(converted);
                }}
              />
            </span>
          ) : (
            ''
          )
        }
      >
        {setupRows.map(row => (
          <WorkbenchValueItem
            key={row.id}
            row={row}
            editingCell={generalEdit?.itemId === row.id ? generalEdit.cell : undefined}
            actions={generalActions}
            landingRef={landingRef}
          />
        ))}
        {generalNeeds.map(need => (
          <WorkbenchValueNeededRow
            key={need.routed.fullName}
            name={need.routed.line.name}
            neededNote={neededForText(need.neededFor)}
            onAdd={() => {
              let added: string | undefined;
              edit(draft => {
                added = addRoutedValue(draft, need.routed);
              });
              if (added) setGeneralEdit({ itemId: added, cell: 'value' });
            }}
          />
        ))}
      </WorkbenchValueSection>
      {!generalRows.length && !generalNeeds.length && !groups.length && (
        <PanelEmptyState
          icon={CARD_ICONS.values}
          message="Add values above"
          description="Type a name and amount, or paste a list"
        />
      )}
      <div className="mt-5 flex flex-col gap-5">
        {groups.map(group => (
          <WorkbenchValueGroupTable
            key={group.key}
            group={group}
            viewsByRow={viewsByRow}
            editingCellId={editingCellId}
            editingNameRowId={editingNameRowId}
            editingColumnKey={columnEdit?.groupKey === group.key ? columnEdit.columnKey : undefined}
            fillingColumnKey={columnFill?.groupKey === group.key ? columnFill.columnKey : undefined}
            fillOffer={shownFillOffer}
            addingRowId={addingRowId}
            landingRef={landingRef}
            actions={rowActions}
            columnActions={columnActions}
            renderAdder={row => renderAdder(group, row)}
            {...(group.key === UNSORTED_GROUP && {
              looseValues: unsortedList,
              looseCount: unsortedRows.length,
            })}
          />
        ))}
        {!hasUnsortedGroup && unsortedList && (
          <WorkbenchMaterialSection
            title={materialGroup(UNSORTED_GROUP).label}
            count={unsortedRows.length}
            isAccented
          >
            {unsortedList}
          </WorkbenchMaterialSection>
        )}
      </div>
      {readings.length > 0 && (
        <div className="mt-5 max-w-xl">
          <WorkbenchValueReadingsSection
            readings={readings}
            onAccept={accepted =>
              edit(draft =>
                acceptStepReadings(
                  draft,
                  { values: accepted },
                  materialCreator(draft, known, memory),
                  activePageId
                )
              )
            }
            onIgnore={reading =>
              edit(draft => {
                draft.ignoredSuggestions.push(reading.key);
              })
            }
          />
        </div>
      )}
      <div className="mt-4 px-2">
        <Button
          variant="ghost"
          size="xs"
          leftIcon={<Plus aria-hidden className={ADD_ICON} />}
          onClick={() => {
            let added: string | undefined;
            edit(draft => {
              added = addValueRow(draft, undefined);
            });
            setEditingNameRowId(added);
          }}
        >
          Add mix
        </Button>
      </div>
      <ConfirmDialog
        isOpen={!!removingPlateRow}
        variant="danger"
        title="Remove from the plate"
        message={removingPlateRow ? plateRemovalMessage(removingPlateRow) : ''}
        confirmText="Remove"
        onConfirm={() => {
          const row = removingPlateRow;
          setRemovingPlateRow(undefined);
          if (row) edit(draft => removePlateRow(draft, row));
        }}
        onCancel={() => setRemovingPlateRow(undefined)}
      />
    </div>
  );
}

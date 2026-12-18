import { useCallback, useMemo, useRef, useState } from 'react';

import { AlertBanner, PanelEmptyState } from '@shared/ui';

import { usePlateSwatches } from '../../../../hooks/usePlateSwatches';
import { useShowTarget } from '../../../../hooks/useShowTarget';
import { useStableColumns } from '../../../../hooks/useStableColumns';
import { useStructuralSharing } from '../../../../hooks/useStructuralSharing';
import { useProtocolData } from '../../../../hooks/useWorkbenchSlice';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { dilutionGroups } from '../../../../utils/dilutions/dilutionGroups';
import { dilutionPrep, singleDilutionPrep } from '../../../../utils/dilutions/dilutionPrep';
import { singleDilutions } from '../../../../utils/dilutions/singleDilutions';
import { focusItem } from '../../../../utils/dom/focusItem';
import {
  type SolvedBoard,
  type CalculationResult,
} from '../../../../utils/formulas/boardCalculation';
import {
  checkCalculationDraft,
  readCalculationDraft,
  type CalculationDraft,
} from '../../../../utils/formulas/calculationDraft';
import {
  insertCalculation,
  removeCalculation,
  updateCalculation,
} from '../../../../utils/formulas/calculationEdits';
import {
  calculationLayout,
  calculationSections,
  type CalculationPart,
  type CalculationSection,
} from '../../../../utils/formulas/calculationSections';
import {
  calculationSuggestions,
  type CalculationSuggestion,
} from '../../../../utils/formulas/calculationSuggestions';
import { calculationMaterial, namesWithin } from '../../../../utils/formulas/formulaScopes';
import { cellWarnings } from '../../../../utils/materials/cellCalculations';
import { displayNameOf } from '../../../../utils/materials/materialLookup';
import { recipeWarnings } from '../../../../utils/materials/materialRecipeCalculations';
import { TOTAL_WELL_VOLUME, WELLS_USED } from '../../../../utils/terms/termList';
import { addNamedValue } from '../../../../utils/values/valueEdits';
import { assaySetupTitleOf, GENERAL } from '../../../../utils/values/valueNames';
import { CARD_ICONS } from '../../board/cardIcons';
import { WorkbenchAddBar } from '../../board/WorkbenchAddBar';

import { WorkbenchCalculationEditor } from './WorkbenchCalculationEditor';
import { CALCULATION_ROW_ATTRIBUTE, WorkbenchCalculationRow } from './WorkbenchCalculationRow';
import { WorkbenchCalculationSection } from './WorkbenchCalculationSection';
import { WorkbenchCalculationSuggestionList } from './WorkbenchCalculationSuggestionList';
import { WorkbenchCalculationTable } from './WorkbenchCalculationTable';
import {
  WorkbenchCalculationWorkedOutGroup,
  type WorkedOutLine,
  type WorkedOutSettings,
} from './WorkbenchCalculationWorkedOutGroup';

import type { WorkedOutTableView } from './WorkbenchCalculationGroupTable';
import type { CalculationTableRowView } from './WorkbenchCalculationTableRow';
import type { CardTarget } from '../../../../utils/cards/createCard';
import type {
  MaterialItem,
  Protocol,
  ProtocolCard,
  CalculationItem,
} from '@odysseus/shared-schemas';

interface GroupView {
  settings: WorkedOutSettings | undefined;
  lines: WorkedOutLine[];
  table: WorkedOutTableView | undefined;
}

interface TableView {
  settings: WorkedOutSettings | undefined;
  rows: CalculationTableRowView[];
}

const WIDE_TABLE_COLUMNS = 3;
const MIN_COLUMN_WIDTH = 320;
const COLUMN_GAP = 24;

const partKey = (part: CalculationPart) =>
  part.kind === 'table' ? part.table.key : part.section.key;

const partWeight = (part: CalculationPart) =>
  part.kind === 'table'
    ? part.table.rows.length + 2
    : 3 +
      part.section.items.length +
      part.section.groups.reduce(
        (rows, view) =>
          rows +
          1 +
          view.lines.filter(line => !line.isIntermediate).length +
          (view.table ? view.table.rows.length + 1 : 0),
        0
      );

const SETTINGS_LABELS: Partial<Record<ProtocolCard['type'], string>> = {
  dilutions: 'Dilutions',
  materials: 'Materials',
};

function prepWarnings(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard
) {
  const byLine = new Map<string, string[]>();
  const preps = [
    ...dilutionGroups(protocol, board).map(group => dilutionPrep(group, protocol, board, '')),
    ...singleDilutions(protocol).map(single => singleDilutionPrep(single, protocol, board, '')),
  ];
  for (const prep of preps) {
    if (prep.kind !== 'ready') continue;
    for (const warning of prep.warnings) {
      byLine.set(warning.id, [...(byLine.get(warning.id) ?? []), warning.text]);
    }
  }
  return byLine;
}

export function WorkbenchCalculationsPanel() {
  const protocol = useProtocolData();
  const board = useWorkbenchStore(state => state.board);
  const activePageId = useWorkbenchStore(state => state.activePageId);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const showTarget = useShowTarget();
  const [openId, setOpenId] = useState<string>();
  const [typed, setTyped] = useState('');
  const columnsRef = useRef<HTMLDivElement>(null);
  const openRow = useCallback(
    () =>
      columnsRef.current?.querySelector<HTMLElement>(
        `[${CALCULATION_ROW_ATTRIBUTE}="${openId}"]`
      ) ?? null,
    [openId]
  );
  const openRowBox = useCallback(() => openRow()?.getBoundingClientRect(), [openRow]);
  const landOnOpenRow = () => focusItem(openRow(), { preventScroll: true });

  const materials = useMemo(
    () => protocol.materials.items.filter(item => item.name.trim()),
    [protocol]
  );
  const swatchOf = usePlateSwatches();
  const assaySetupTitle = assaySetupTitleOf(protocol);
  const sections = useMemo(
    () => calculationSections(protocol.calculations, materials, board, assaySetupTitle),
    [protocol.calculations, materials, board, assaySetupTitle]
  );
  const warnings = useMemo(
    () =>
      new Map([
        ...prepWarnings(protocol, board),
        ...recipeWarnings(protocol, board),
        ...cellWarnings(board),
      ]),
    [protocol, board]
  );
  const results = useStructuralSharing(
    useMemo(
      (): Partial<Record<string, CalculationResult>> => Object.fromEntries(board.results),
      [board]
    )
  );
  const layout = useMemo(() => calculationLayout(sections, board), [sections, board]);
  const workedOut = useStructuralSharing(
    useMemo(() => {
      const settingsOf = (target: CardTarget): WorkedOutSettings | undefined => {
        const label = SETTINGS_LABELS[target.type];
        return label ? { label, target } : undefined;
      };
      const lineOf = (line: {
        id: string;
        name: string;
        isIntermediate?: boolean;
      }): WorkedOutLine => ({
        id: line.id,
        name: line.name,
        result: board.results.get(line.id),
        warnings: warnings.get(line.id) ?? [],
        isIntermediate: !!line.isIntermediate,
      });
      const groups = layout.parts.flatMap(
        (part): Array<[string, GroupView]> =>
          part.kind === 'section'
            ? part.section.groups.map(({ group, lines, table }): [string, GroupView] => [
                `${part.section.key}/${group.key}`,
                {
                  settings: settingsOf(group.settings),
                  lines: lines.map(lineOf),
                  table: table && {
                    columns: table.columns,
                    rows: table.rows.map(row => ({
                      ...row,
                      subject: group.subject,
                      lines: row.lines.map(line => line && lineOf(line)),
                    })),
                  },
                },
              ])
            : []
      );
      const tables = layout.parts.flatMap(
        (part): Array<[string, TableView]> =>
          part.kind === 'table'
            ? [
                [
                  part.table.key,
                  {
                    settings: settingsOf(part.table.settings),
                    rows: part.table.rows.map(row => ({ ...row, lines: row.lines.map(lineOf) })),
                  },
                ],
              ]
            : []
      );
      return { groups: Object.fromEntries(groups), tables: Object.fromEntries(tables) };
    }, [layout, board, warnings])
  );

  const sectionOf = ({ materialId }: CalculationItem) =>
    materials.some(material => material.id === materialId) ? materialId : GENERAL;
  const edit = (mutate: (draft: Protocol) => void) => updateProtocol(mutate);

  const insertDraft = ({ savedName, formula, material }: CalculationDraft) => {
    let added: string | undefined;
    edit(draft => {
      added = insertCalculation(draft, { name: savedName, formula }, sectionOf, material);
    });
    return added;
  };

  const addCalculation = (material: MaterialItem, text: string) => {
    const typedInSection = readCalculationDraft(text, board, () => material);
    if (typedInSection) setOpenId(insertDraft(typedInSection));
  };

  const typedDraft = useMemo(
    () => readCalculationDraft(typed, board, name => calculationMaterial(name, materials)),
    [typed, board, materials]
  );
  const typedCheck = useMemo(
    () => typedDraft && checkCalculationDraft(typedDraft, board),
    [typedDraft, board]
  );
  const [onlyPart] = layout.parts;
  const isTitled =
    layout.parts.length > 1 ||
    (onlyPart?.kind === 'section' && onlyPart.section.key !== GENERAL) ||
    onlyPart?.kind === 'table';
  const isEmpty = !layout.parts.length && !layout.missing.length;

  const addTyped = () => {
    if (!typedDraft) return;
    const added = insertDraft(typedDraft);
    if (!typedDraft.formula || typedCheck?.problem) setOpenId(added);
    setTyped('');
  };

  const addSuggestion = (material: MaterialItem | undefined, suggestion: CalculationSuggestion) =>
    edit(draft => {
      insertCalculation(
        draft,
        { name: suggestion.name, formula: suggestion.formula },
        sectionOf,
        material
      );
    });

  const ownItems = (section: CalculationSection) =>
    section.items.map(calculation => (
      <WorkbenchCalculationRow
        key={calculation.id}
        calculationId={calculation.id}
        name={board.ids.get(calculation.id)?.name ?? calculation.name}
        result={results[calculation.id]}
        material={section.material}
        isOpen={calculation.id === openId}
        onOpen={setOpenId}
      />
    ));
  const open = sections
    .flatMap(section =>
      section.items.map(calculation => ({ calculation, material: section.material }))
    )
    .find(({ calculation }) => calculation.id === openId);

  const renderPart = (part: CalculationPart) => {
    if (part.kind === 'table') {
      const view = workedOut.tables[part.table.key];
      return (
        <WorkbenchCalculationTable
          key={part.table.key}
          title={part.table.title}
          columns={part.table.columns}
          rows={view.rows}
          settings={view.settings}
          swatchOf={swatchOf}
          onShow={showTarget}
        />
      );
    }
    const { section } = part;
    const { material, groups } = section;
    const { title } = section;
    return (
      <WorkbenchCalculationSection
        key={section.key}
        title={isTitled ? title : undefined}
        kind={material?.type ?? ''}
        swatch={swatchOf(section.owner)}
        addPlaceholder={`Add to ${title}`}
        suggestions={material ? calculationSuggestions(board, material) : []}
        suggestionTitle={suggestion => namesWithin(suggestion.formula, board, material)}
        onAdd={material ? text => addCalculation(material, text) : undefined}
        onSuggest={suggestion => addSuggestion(material, suggestion)}
      >
        {groups.map(({ group }) => {
          const view = workedOut.groups[`${section.key}/${group.key}`];
          return (
            <WorkbenchCalculationWorkedOutGroup
              key={group.key}
              title={group.title}
              lines={view.lines}
              table={view.table}
              subject={group.subject}
              settings={view.settings}
              onShow={showTarget}
            />
          );
        })}
        {ownItems(section)}
      </WorkbenchCalculationSection>
    );
  };
  const isWide = (part: CalculationPart) =>
    (part.kind === 'table'
      ? [part.table]
      : part.section.groups.flatMap(({ table }) => table ?? [])
    ).some(table => table.columns.length >= WIDE_TABLE_COLUMNS);
  const wideParts = layout.parts.filter(isWide);
  const flowingParts = layout.parts.filter(part => !isWide(part));
  const columns = useStableColumns({
    containerRef: columnsRef,
    items: flowingParts,
    keyOf: partKey,
    weightOf: partWeight,
    minColumnWidth: MIN_COLUMN_WIDTH,
    gap: COLUMN_GAP,
  });

  return (
    <div className="px-2 pb-3 pt-1">
      <div className="mb-6 px-2 pt-2">
        <WorkbenchAddBar
          value={typed}
          placeholder={`e.g. Total vol. = ${WELLS_USED.word} × ${TOTAL_WELL_VOLUME.word}`}
          itemLabel="Calculation"
          onValueChange={setTyped}
          onSubmit={addTyped}
          onEscape={() => setTyped('')}
        />
        {typedDraft && (
          <p className="pb-1 pt-1.5 text-label-xs text-muted-foreground">
            <b className="font-semibold text-foreground">{typedDraft.savedName}</b>
            {typedCheck?.answer && (
              <>
                {' = '}
                <span className="font-mono text-action">{typedCheck.answer}</span>
              </>
            )}
            {typedDraft.material && ` · under ${displayNameOf(typedDraft.material)}`}
            {typedDraft.savedName !== typedDraft.name && (
              <span className="text-warning-text"> · {typedDraft.name} is already used</span>
            )}
            {typedCheck?.problem && (
              <span className="text-warning-text"> · {typedCheck.problem}</span>
            )}
            {!typedDraft.formula && ' · press Enter to write its formula'}
          </p>
        )}
        {typedDraft?.material && (
          <WorkbenchCalculationSuggestionList
            suggestions={calculationSuggestions(board, typedDraft.material)}
            suggestionTitle={suggestion =>
              namesWithin(suggestion.formula, board, typedDraft.material)
            }
            className="flex"
            onSuggest={suggestion => {
              addSuggestion(typedDraft.material, suggestion);
              setTyped('');
            }}
          />
        )}
      </div>
      {isEmpty && (
        <PanelEmptyState
          icon={CARD_ICONS.calculations}
          message="Add a calculation above"
          description="Name it, or type Name = formula"
        />
      )}
      {layout.missing.length > 0 && (
        <AlertBanner
          variant="warning"
          title={`${layout.missing.length} ${layout.missing.length === 1 ? 'thing' : 'things'} missing`}
          animate={false}
          spacing="lg"
          className="mx-2"
        >
          <ul className="flex flex-col gap-1">
            {layout.missing.map(note => (
              <li key={note.message}>
                {note.message}
                <span className="text-muted-foreground"> · {note.subjects.join(', ')}</span>
              </li>
            ))}
          </ul>
        </AlertBanner>
      )}
      {wideParts.length > 0 && (
        <div className="mb-6 flex flex-col gap-6">{wideParts.map(renderPart)}</div>
      )}
      {open && (
        <WorkbenchCalculationEditor
          key={open.calculation.id}
          calculation={open.calculation}
          material={open.material}
          board={board}
          anchorOf={openRowBox}
          onChange={change =>
            edit(draft => updateCalculation(draft, open.calculation.id, change, open.material))
          }
          onAddMissing={name =>
            edit(draft =>
              addNamedValue(draft, { name, value: '', unit: '' }, open.material, activePageId)
            )
          }
          onRemove={() => {
            landOnOpenRow();
            edit(draft => removeCalculation(draft, open.calculation.id));
            setOpenId(undefined);
          }}
          onClose={() => {
            landOnOpenRow();
            setOpenId(undefined);
          }}
        />
      )}
      <div ref={columnsRef} className="flex items-start gap-x-6">
        {columns.map((column, index) => (
          <div key={index} className="flex min-w-0 flex-1 flex-col gap-6">
            {column.map(renderPart)}
          </div>
        ))}
      </div>
    </div>
  );
}

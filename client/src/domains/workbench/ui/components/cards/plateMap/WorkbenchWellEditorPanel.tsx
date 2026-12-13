import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import { Plus } from 'lucide-react';
import { createPortal } from 'react-dom';

import { Button } from '@shared/ui';

import { placeBeside, usePanelPosition } from '../../../../hooks/usePanelPosition';
import { useWorkbenchData } from '../../../../hooks/useWorkbenchSlice';
import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { dilutionRuns, firstRuns } from '../../../../utils/dilutions/dilutionRuns';
import { startingSeries } from '../../../../utils/dilutions/seriesMatching';
import { runCounts } from '../../../../utils/dilutions/seriesNumbers';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { createId } from '../../../../utils/ids/createId';
import { canListInstances } from '../../../../utils/materials/instanceLists';
import {
  addInstance,
  hasInstances,
  instanceIdFact,
  instanceListName,
  instanceSubjectNames,
  startInstances,
  type ListedMaterial,
} from '../../../../utils/materials/materialInstances';
import { displayNameOf, findNamed } from '../../../../utils/materials/materialLookup';
import {
  learnedInstanceFields,
  startingInstanceFieldsOf,
} from '../../../../utils/materials/materialMemory';
import { linkOwner, namedTarget } from '../../../../utils/materials/plateLinks';
import { nameChangeOf } from '../../../../utils/materials/renameFollowing';
import { ratioRow } from '../../../../utils/plateMap/cellRatios';
import { MIXED_LABWARE_WORDS, wordsForTypes } from '../../../../utils/plateMap/labwareCatalog';
import { indicatorKindOf, shownColorOf } from '../../../../utils/plateMap/plateLayers';
import { seriesSummary, type StepSeries } from '../../../../utils/plateMap/plateSeries';
import {
  dilutionLineOf,
  hasTopAndFactor,
  lineUnitOf,
  paintSeries,
  removeSeries,
  seriesFit,
  seriesFormFor,
  seriesPreview,
  setSeriesNumber,
  writeSeries,
  type SeriesFit,
  type SeriesForm,
} from '../../../../utils/plateMap/seriesEdits';
import {
  inheritedSeriesValue,
  ownSeriesValue,
  withOwnTop,
} from '../../../../utils/plateMap/seriesValues';
import {
  lineNamed,
  linesOffWells,
  moveWellsToLine,
  recolorValue,
  nameElsewhere,
  removeLineFromWells,
  renameLine,
  renameValue,
  setRatioPartner,
  setWellsAmount,
  setWellsInstance,
  setWellsText,
  setWellsUnit,
  toggleIndicatorPart,
  startingLineId,
  wellRows,
  type HeldName,
  type WellRow,
} from '../../../../utils/plateMap/wellEdits';
import { selectionName } from '../../../../utils/plateMap/wellSelection';
import { knownNamesIn } from '../../../../utils/plateMap/wellValueSuggestions';
import { ADD_ICON } from '../../board/addIconClass';
import { WIDE_POPOUT_PANEL } from '../../board/popoutPanelClass';

import { selectionBox } from './selectionBox';
import { useUpdatePlateMap } from './useUpdatePlateMap';
import {
  WorkbenchWellLineRow,
  type WellInstancePick,
  type WellSwatch,
} from './WorkbenchWellLineRow';
import { WorkbenchWellSeriesForm } from './WorkbenchWellSeriesForm';

import type { lineLayers } from '../../../../utils/plateMap/plateLayers';
import type { PlateMapSheet, PlateMapTab } from '../../../../utils/plateMap/plateMapTabs';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type { MaterialInstance, MaterialItem, PlateMap, Protocol } from '@odysseus/shared-schemas';

interface DraftLine {
  lineId: string;
  name: string;
}

interface EditorRow {
  row: WellRow;
  lineId: string;
  draft: DraftLine | undefined;
}

interface WorkbenchWellEditorPanelProps {
  card: ShownPlateMap;
  tab: PlateMapTab;
  sheet: PlateMapSheet;
  keys: ReadonlySet<string>;
  startedNames: ReadonlyMap<string, HeldName>;
  layers: ReturnType<typeof lineLayers>;
  wellsRef: RefObject<HTMLElement>;
  focusesFirstRow: boolean;
  onClear: () => void;
  onClose: () => void;
}

const BLANK_ROW: WellRow = {
  line: undefined,
  value: undefined,
  heldValues: [],
  text: '',
  isTextMixed: false,
  amount: '',
  isAmountMixed: false,
  unit: '',
  seriesId: undefined,
};

export function WorkbenchWellEditorPanel({
  card,
  tab,
  sheet,
  keys,
  startedNames,
  layers,
  wellsRef,
  focusesFirstRow,
  onClear,
  onClose,
}: WorkbenchWellEditorPanelProps) {
  const board = useWorkbenchStore(state => state.board);
  const seriesById = useWorkbenchStore(state => state.protocol.series);
  const knownNames = useWorkbenchData(state => knownNamesIn(state.protocol));
  const updatePlateMap = useUpdatePlateMap(card.id);
  const editorRef = useRef<HTMLDivElement>(null);
  const seriesButtonRef = useRef<HTMLButtonElement>(null);
  const selectionAnchor = useCallback(
    () => (wellsRef.current ? selectionBox(wellsRef.current, keys) : undefined),
    [wellsRef, keys]
  );
  const editorPosition = usePanelPosition(editorRef, selectionAnchor, placeBeside);
  const [drafts, setDrafts] = useState<DraftLine[]>([]);
  const [freshLineId] = useState(createId);
  const rowKeys = useRef(new Map<string, string>());
  const [openSeries, setOpenSeries] = useState<SeriesForm>();
  const [fit, setFit] = useState<SeriesFit>();
  const protocol = useWorkbenchStore(state => state.protocol);
  const memory = useMaterialMemoryStore(state => state.memory);
  const runs = useMemo(() => dilutionRuns(protocol), [protocol]);
  const keyList = [...keys];
  const onWells = wellRows(card, keyList).flatMap(row =>
    row.line ? [{ row, lineId: row.line.id, draft: undefined }] : []
  );
  const shownDrafts: DraftLine[] =
    onWells.length || drafts.length
      ? drafts
      : [{ lineId: startingLineId(card, keyList) ?? freshLineId, name: '' }];
  const rows: EditorRow[] = [
    ...onWells,
    ...shownDrafts.map(draft => ({
      row: { ...BLANK_ROW, line: card.lines.find(line => line.id === draft.lineId) },
      lineId: draft.lineId,
      draft,
    })),
  ];
  const offeredNames = (lineId: string) => [
    ...new Set(
      linesOffWells(card, keyList)
        .filter(line => line.id !== lineId && !shownDrafts.some(draft => draft.lineId === line.id))
        .map(line => line.name)
    ),
  ];
  const words = wordsForTypes(
    tab.kind === 'plate' ? [tab.plate.labware] : card.otherLabware.map(set => set.labware)
  );
  const { noun, plural } = words;
  const where = selectionName(sheet, keys);
  const count =
    words === MIXED_LABWARE_WORDS
      ? `${keys.size} selected`
      : `${keys.size} ${keys.size === 1 ? noun : plural}`;

  useEffect(() => {
    setOpenSeries(undefined);
    setDrafts([]);
  }, [keys]);

  const writeRow = (target: EditorRow, change: (draft: PlateMap, protocol: Protocol) => void) => {
    const pending = target.draft;
    updatePlateMap((draft, protocol) => {
      change(draft, protocol);
      if (pending?.name) renameLine(draft, target.lineId, pending.name);
    });
    if (pending) setDrafts(shownDrafts.filter(draft => draft !== pending));
  };

  const instancePickOf = (
    row: WellRow
  ): { material: MaterialItem; pick: WellInstancePick } | undefined => {
    const targets = row.heldValues.map(value => namedTarget(protocol, value, value.text));
    const material = targets[0]?.material;
    if (!material || !canListInstances(material)) return undefined;
    if (targets.some(target => target?.material.id !== material.id)) return undefined;
    const chosen = new Set(targets.map(target => target?.instance?.id));
    const options = (material.instances?.rows ?? [])
      .filter(instance => instance.name.trim())
      .map(instance => {
        const fact = instanceIdFact(instance.values);
        return {
          value: instance.id,
          label: instance.name.trim(),
          ...(fact && { description: fact }),
        };
      });
    return {
      material,
      pick: {
        materialName: displayNameOf(material),
        listLabel: instanceListName(material),
        options,
        chosenId: chosen.size === 1 ? [...chosen][0] : undefined,
        isMixed: chosen.size > 1,
      },
    };
  };

  const swatchOf = (row: WellRow, lineId: string): WellSwatch | undefined => {
    const [held, ...others] = row.heldValues;
    if (!held || others.length) return undefined;
    const instanceName = namedTarget(protocol, held, held.text)?.instance?.name.trim();
    const role = layers.find(layer => layer.line.id === lineId)?.role;
    const kind = role && indicatorKindOf(role);
    return {
      valueId: held.id,
      color: kind ? shownColorOf(card, held, kind) : undefined,
      owner: instanceName ? instanceName : held.text,
    };
  };

  const writeInstance = (
    target: EditorRow,
    materialId: string,
    chooseInstance: (material: ListedMaterial) => MaterialInstance | undefined
  ) =>
    writeRow(target, (draft, protocolDraft) => {
      const material = protocolDraft.materials.items.find(item => item.id === materialId);
      if (!material) return;
      startInstances(
        material,
        startingInstanceFieldsOf(memory, material),
        learnedInstanceFields(memory, material)
      );
      const instance = hasInstances(material) ? chooseInstance(material) : undefined;
      if (!instance) return;
      const link = { materialId, instanceId: instance.id, name: instance.name.trim() };
      const text = instanceSubjectNames(protocolDraft)({ material, instance });
      setWellsInstance(draft, keyList, target.lineId, link, text);
    });

  const rowKeyOf = (lineId: string) => rowKeys.current.get(lineId) ?? lineId;

  const keepRowOnLine = (fromId: string, toId: string) => {
    const [fromKey, toKey] = [rowKeyOf(fromId), rowKeyOf(toId)];
    rowKeys.current.set(toId, fromKey).set(fromId, toKey);
  };

  const nameRow = (target: EditorRow, name: string) => {
    const existing = lineNamed(card, keyList, name);
    if (target.draft) {
      const next = existing ? { lineId: existing.id, name: '' } : { lineId: createId(), name };
      keepRowOnLine(target.lineId, next.lineId);
      setDrafts(shownDrafts.map(draft => (draft === target.draft ? next : draft)));
      return;
    }
    if (existing) keepRowOnLine(target.lineId, existing.id);
    updatePlateMap(draft =>
      existing
        ? moveWellsToLine(draft, keyList, target.lineId, existing.id)
        : renameLine(draft, target.lineId, name)
    );
  };

  const startingSeriesFor = ({ heldValues, amount, unit }: WellRow, lineId: string) => {
    const [held, ...others] = heldValues;
    const starting =
      held && !others.length
        ? startingSeries(protocol, board, linkOwner(protocol, held, held.text))
        : undefined;
    const typed = { top: amount, unit: unit || lineUnitOf(card, seriesById, lineId) };
    return starting && (starting.top ? starting : { ...starting, ...typed });
  };

  const changeSeries = (change: Partial<SeriesForm>) => {
    if (!openSeries) return;
    const next = { ...openSeries, ...change, ...withOwnTop(openSeries, change, board.kinds) };
    let { seriesId } = next;
    const target = rows.find(candidate => candidate.lineId === next.lineId);
    const starting: StepSeries | undefined =
      target && seriesId === undefined ? startingSeriesFor(target.row, target.lineId) : undefined;
    const write = (draft: PlateMap, protocolDraft: Protocol) => {
      if (starting) {
        seriesId = createId();
        protocolDraft.series[seriesId] = starting;
      }
      seriesId = writeSeries(draft, protocolDraft.series, sheet, keys, { ...next, seriesId });
    };
    if (target) writeRow(target, write);
    else updatePlateMap(write);
    setOpenSeries({ ...next, seriesId });
  };

  const finishSeries = () => {
    const isOnWells = openSeries?.seriesId !== undefined;
    if (openSeries && !isOnWells && hasTopAndFactor(openSeries, board)) changeSeries({});
    setOpenSeries(undefined);
  };

  const existingSeries = runs.map(run => {
    const points = runCounts(run, board.kinds).points;
    return {
      value: run.key,
      label: [
        run.subject || 'Unnamed dilution',
        seriesSummary(run.series, undefined, board),
        points === undefined ? '' : `${points} points`,
      ]
        .filter(Boolean)
        .join(' · '),
    };
  });

  const pickExisting = (rowText: string, seriesId: string) => {
    const series = seriesById[seriesId];
    if (!openSeries || !series) return;
    const direction = card.seriesDirections[seriesId] ?? openSeries.direction;
    const rowLineId = openSeries.lineId;
    const lineId = dilutionLineOf(card, seriesById, seriesId) ?? rowLineId;
    const next = seriesFormFor(lineId, seriesId, series, direction, { amount: '', unit: '' });
    const material =
      'top' in series
        ? protocol.materials.items.find(item => item.id === series.materialId)
        : undefined;
    const holdsReplicates = [...firstRuns(protocol, runs)].some(
      ([owner, run]) =>
        run.key === seriesId && ownSeriesValue(board.kinds, owner, run.series, 'replicates')
    );
    const label = rowText.trim() ? rowText.trim() : (material?.name.trim() ?? '');
    const write = (draft: PlateMap, protocolDraft: Protocol) => {
      const isMoving = lineId !== rowLineId;
      if (isMoving && draft.lines.some(line => line.id === rowLineId)) {
        setWellsText(draft, keyList, rowLineId, '');
      }
      if (label) setWellsText(draft, keyList, lineId, label);
      const target = protocolDraft.series[seriesId];
      if (target && 'top' in target && !holdsReplicates) delete target.replicates;
      paintSeries(draft, protocolDraft.series, sheet, keys, lineId, seriesId, direction);
    };
    const row = rows.find(candidate => candidate.lineId === rowLineId);
    if (row && lineId === rowLineId) writeRow(row, write);
    else {
      updatePlateMap(write);
      if (row?.draft) setDrafts(shownDrafts.filter(draft => draft !== row.draft));
    }
    const painted = useWorkbenchStore
      .getState()
      .protocol.plateMaps.find(candidate => candidate.id === card.id);
    const [firstKey] = keyList;
    const landedOn = painted?.lines.find(
      line => painted.samples[firstKey]?.[line.id]?.seriesId === seriesId
    );
    setOpenSeries({ ...next, lineId: landedOn?.id ?? next.lineId });
    setFit(seriesFit(sheet, keys, direction, series));
  };

  const chooseFit = (keepsPlanned: boolean) => {
    const seriesId = openSeries?.seriesId;
    if (!keepsPlanned && seriesId && fit) {
      const isInherited = !!inheritedSeriesValue(board.kinds, openSeries, 'points');
      updatePlateMap((_draft, protocolDraft) =>
        setSeriesNumber(protocolDraft, seriesId, 'points', isInherited ? String(fit.fits) : '')
      );
    }
    setFit(undefined);
  };

  const removeOpenSeries = (seriesId: string) => {
    updatePlateMap(draft => removeSeries(draft, seriesId));
    setOpenSeries(undefined);
  };

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return createPortal(
    <div
      ref={editorRef}
      role="dialog"
      aria-label={`Edit ${where || count}`}
      className={WIDE_POPOUT_PANEL}
      style={editorPosition}
    >
      <div className="flex items-center gap-2">
        <b className="text-label-md text-foreground">{where || count}</b>
        {where && <span className="text-caption text-muted-foreground">{count}</span>}
        <span className="flex-1" />
        <Button variant="ghost" size="sm" onClick={onClear}>
          Clear
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            finishSeries();
            onClose();
          }}
        >
          Done
        </Button>
      </div>
      {rows.map((target, index) => {
        const { row, lineId, draft } = target;
        const series = row.seriesId === undefined ? undefined : seriesById[row.seriesId];
        const edit = (change: (draft: PlateMap) => void) => writeRow(target, change);
        const form = openSeries?.lineId === lineId ? openSeries : undefined;
        const started = draft ? undefined : startedNames.get(lineId);
        const wasInstance = !!started && !!namedTarget(protocol, started, started.text)?.instance;
        const sharedName =
          started && !wasInstance && nameChangeOf(started, row.text)
            ? nameElsewhere(card, lineId, started.valueId, keyList)
            : undefined;
        const picked = instancePickOf(row);
        const swatch = swatchOf(row, lineId);
        return (
          <div key={rowKeyOf(lineId)} data-focus-item className="flex flex-col gap-2">
            <WorkbenchWellLineRow
              words={words}
              knownNames={knownNames}
              row={row}
              instancePick={picked?.pick}
              swatch={swatch}
              lineName={draft?.name ? draft.name : (row.line?.name ?? '')}
              lineOffers={offeredNames(lineId)}
              textPlaceholder={
                index === 0
                  ? `What's in ${keys.size === 1 ? `this ${noun}` : `these ${plural}`}`
                  : 'Another line'
              }
              seriesText={
                series && seriesSummary(series, card.seriesDirections[row.seriesId ?? ''], board)
              }
              autoRole={layers.find(layer => layer.line.id === lineId)?.role}
              showsRole={sheet.isPlate}
              canRemove={!draft && rows.length > 1}
              inputRef={index === 0 && focusesFirstRow ? focusOnMount : undefined}
              sharedName={sharedName}
              ratio={row.line && ratioRow(card, seriesById, keyList, row.line, board)}
              onTextChange={text => edit(change => setWellsText(change, keyList, lineId, text))}
              onRenameLine={name => nameRow(target, name)}
              onPartnerChange={partnerId =>
                updatePlateMap(change => setRatioPartner(change, lineId, partnerId))
              }
              onRenameEverywhere={() =>
                started && updatePlateMap(change => renameValue(change, started.valueId, row.text))
              }
              onAmountChange={amount =>
                edit(change => setWellsAmount(change, keyList, lineId, amount))
              }
              onUnitChange={unit => edit(change => setWellsUnit(change, keyList, lineId, unit))}
              onRoleChange={role =>
                updatePlateMap(change => {
                  const line = change.lines.find(candidate => candidate.id === lineId);
                  if (line) line.role = role;
                })
              }
              onToggleIndicatorPart={part =>
                updatePlateMap(change => toggleIndicatorPart(change, lineId, part))
              }
              onRemove={() =>
                updatePlateMap(change => removeLineFromWells(change, keyList, lineId))
              }
              onPickInstance={instanceId =>
                picked &&
                writeInstance(target, picked.material.id, material =>
                  material.instances.rows.find(instance => instance.id === instanceId)
                )
              }
              onCreateInstance={name =>
                picked &&
                writeInstance(
                  target,
                  picked.material.id,
                  material =>
                    findNamed(material.instances.rows, name, instance => instance.name) ??
                    addInstance(material, name)
                )
              }
              onClearInstance={() =>
                picked &&
                writeRow(target, change =>
                  setWellsText(change, keyList, lineId, picked.pick.materialName)
                )
              }
              onPickColor={color =>
                swatch && updatePlateMap(change => recolorValue(change, swatch.valueId, color))
              }
              seriesButtonRef={form ? seriesButtonRef : undefined}
              onOpenSeries={() =>
                setOpenSeries(
                  seriesFormFor(
                    lineId,
                    row.seriesId,
                    series ?? startingSeriesFor(row, lineId),
                    card.seriesDirections[row.seriesId ?? ''] ?? 'right',
                    {
                      amount: row.amount,
                      unit: row.unit || lineUnitOf(card, seriesById, lineId),
                    }
                  )
                )
              }
            />
            {form && (
              <div
                role="presentation"
                onKeyDown={event => {
                  if (event.key !== 'Escape' || event.defaultPrevented) return;
                  event.preventDefault();
                  seriesButtonRef.current?.focus();
                  setOpenSeries(undefined);
                }}
              >
                <WorkbenchWellSeriesForm
                  words={words}
                  form={form}
                  isUnnamed={!row.text.trim() && !row.isTextMixed}
                  preview={seriesPreview(card, sheet, keys, form, board)}
                  board={board}
                  firstFieldRef={focusOnMount}
                  onChange={changeSeries}
                  onDone={finishSeries}
                  onRemove={
                    form.seriesId === undefined
                      ? undefined
                      : () => form.seriesId && removeOpenSeries(form.seriesId)
                  }
                  existing={existingSeries}
                  onPickExisting={seriesId => pickExisting(row.text, seriesId)}
                  fit={fit}
                  onFitChoice={chooseFit}
                />
              </div>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className="inline-flex items-center gap-1 self-start text-body-sm text-primary hover:underline"
        onClick={() => setDrafts([...shownDrafts, { lineId: createId(), name: '' }])}
      >
        <Plus aria-hidden className={ADD_ICON} />
        Add line
      </button>
    </div>,
    document.body
  );
}

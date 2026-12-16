import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';

import { normalizeMaterialKey } from '@odysseus/shared-schemas';
import { Plus } from 'lucide-react';
import { createPortal } from 'react-dom';

import { Button } from '@shared/ui';

import { placeBeside, usePanelPosition } from '../../../../hooks/usePanelPosition';
import { useWorkbenchData } from '../../../../hooks/useWorkbenchSlice';
import { useLabMemoryStore } from '../../../../stores/labMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { dilutionRuns, firstRuns } from '../../../../utils/dilutions/dilutionRuns';
import { startingSeries } from '../../../../utils/dilutions/seriesMatching';
import { runCounts } from '../../../../utils/dilutions/seriesNumbers';
import { focusItem } from '../../../../utils/dom/focusItem';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { readNumber } from '../../../../utils/formulas/quantities';
import { createId } from '../../../../utils/ids/createId';
import { countBareNumbersAsCells, isCellsValue } from '../../../../utils/materials/cellUnits';
import { canListInstances } from '../../../../utils/materials/instanceLists';
import {
  learnedInstanceFields,
  startingInstanceFieldsOf,
} from '../../../../utils/materials/labMemory';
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
import { linkOwner, namedTarget } from '../../../../utils/materials/plateLinks';
import { nameChangeOf } from '../../../../utils/materials/renameFollowing';
import { ratioRow } from '../../../../utils/plateMap/cellRatios';
import { MIXED_LABWARE_WORDS, wordsForTypes } from '../../../../utils/plateMap/labwareCatalog';
import {
  controlAt,
  controlSuggestions,
  recolorControl,
  setWellsControl,
  typeWellsControl,
} from '../../../../utils/plateMap/plateControls';
import { indicatorKindOf, shownColorOf } from '../../../../utils/plateMap/plateLayers';
import { seriesSummary, seriesUnit, type StepSeries } from '../../../../utils/plateMap/plateSeries';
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
  startingLineId,
  moveWellsToLine,
  recolorValue,
  nameElsewhere,
  newLine,
  removeLineFromWells,
  renameLine,
  renameLineValue,
  setRatioPartner,
  setWellsAmount,
  setWellsInstance,
  setWellsText,
  setWellsUnit,
  toggleIndicatorPart,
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
import { WorkbenchWellControlField } from './WorkbenchWellControlField';
import {
  WorkbenchWellLineRow,
  type WellInstancePick,
  type WellSwatch,
} from './WorkbenchWellLineRow';
import { WorkbenchWellSeriesForm } from './WorkbenchWellSeriesForm';

import type { lineLayers } from '../../../../utils/plateMap/plateLayers';
import type { PlateMapSheet, PlateMapTab } from '../../../../utils/plateMap/plateMapTabs';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type {
  LineValue,
  MaterialInstance,
  MaterialItem,
  PlateLine,
  PlateMap,
  Protocol,
  ProtocolSeries,
} from '@odysseus/shared-schemas';

interface EditorRow {
  row: WellRow;
  lineId: string;
  draft: PlateLine | undefined;
}

interface FollowedLine {
  lineId: string;
  part: 'text' | 'name';
}

interface WorkbenchWellEditorPanelProps {
  freshLineId: string;
  card: ShownPlateMap;
  tab: PlateMapTab;
  sheet: PlateMapSheet;
  keys: ReadonlySet<string>;
  startedNames: ReadonlyMap<string, HeldName>;
  onEmptyName: (lineId: string) => void;
  layers: ReturnType<typeof lineLayers>;
  wellsRef: RefObject<HTMLElement>;
  onClear: () => void;
  onClose: () => void;
}

const LINE_ROW = 'data-line-id';

const lineRowOf = (element: Element) => element.closest(`[${LINE_ROW}]`);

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
  wellCount: 0,
};

export function WorkbenchWellEditorPanel({
  freshLineId,
  card,
  tab,
  sheet,
  keys,
  startedNames,
  onEmptyName,
  layers,
  wellsRef,
  onClear,
  onClose,
}: WorkbenchWellEditorPanelProps) {
  const board = useWorkbenchStore(state => state.board);
  const seriesById = useWorkbenchStore(state => state.protocol.series);
  const knownNames = useWorkbenchData(state => knownNamesIn(state.protocol));
  const updatePlateMap = useUpdatePlateMap(card.id);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const editorRef = useRef<HTMLDivElement>(null);
  const seriesButtonRef = useRef<HTMLButtonElement>(null);
  const selectionAnchor = useCallback(
    () => (wellsRef.current ? selectionBox(wellsRef.current, keys) : undefined),
    [wellsRef, keys]
  );
  const editorPosition = usePanelPosition(editorRef, selectionAnchor, placeBeside);
  const [drafts, setDrafts] = useState<PlateLine[]>([]);
  const [firstLineId] = useState(() => startingLineId(card, [...keys]) ?? freshLineId);
  const [followed, setFollowed] = useState<FollowedLine>();
  const rowOrder = useRef<string[]>([]);
  const [openSeries, setOpenSeries] = useState<SeriesForm>();
  const [fit, setFit] = useState<SeriesFit>();
  const protocol = useWorkbenchStore(state => state.protocol);
  const memory = useLabMemoryStore(state => state.memory);
  const rememberControlName = useLabMemoryStore(state => state.rememberControlName);
  const runs = useMemo(() => dilutionRuns(protocol), [protocol]);
  const keyList = [...keys];
  const heldRows = wellRows(card, keyList);
  const shownDrafts =
    heldRows.length || drafts.length
      ? drafts.filter(draft => !heldRows.some(row => row.line?.id === draft.id))
      : [newLine(freshLineId)];
  const plateIndexOf = (lineId: string) => card.lines.findIndex(line => line.id === lineId);
  const inShownOrder = (unordered: EditorRow[]): EditorRow[] => {
    const order = rowOrder.current;
    for (const { lineId } of unordered) {
      if (order.includes(lineId)) continue;
      const plateIndex = plateIndexOf(lineId);
      const before =
        plateIndex === -1 ? -1 : order.findIndex(other => plateIndexOf(other) > plateIndex);
      if (lineId === freshLineId) order.unshift(lineId);
      else if (before === -1) order.push(lineId);
      else order.splice(before, 0, lineId);
    }
    return unordered.sort((a, b) => order.indexOf(a.lineId) - order.indexOf(b.lineId));
  };
  const rows = inShownOrder([
    ...shownDrafts.map(draft => ({
      row: { ...BLANK_ROW, line: card.lines.find(line => line.id === draft.id) },
      lineId: draft.id,
      draft,
    })),
    ...heldRows.flatMap(row => (row.line ? [{ row, lineId: row.line.id, draft: undefined }] : [])),
  ]);
  const offeredNames = (lineId: string) => [
    ...new Set(
      linesOffWells(card, keyList)
        .filter(line => line.id !== lineId && !shownDrafts.some(draft => draft.id === line.id))
        .map(line => line.name)
    ),
  ];
  const words = wordsForTypes(
    tab.kind === 'plate' ? [tab.plate.labware] : card.otherLabware.map(set => set.labware)
  );
  const { noun, plural } = words;
  const here = keys.size === 1 ? `this ${noun}` : `these ${plural}`;
  const heldControlIds = new Set(keyList.map(key => card.control[key]));
  const isControlMixed = heldControlIds.size > 1;
  const heldControl = isControlMixed ? undefined : controlAt(protocol.controls, card, keyList[0]);
  const sheetKeys = new Set(sheet.positions.map(position => position.key));
  const where = selectionName(sheet, keys);
  const count =
    words === MIXED_LABWARE_WORDS
      ? `${keys.size} selected`
      : `${keys.size} ${keys.size === 1 ? noun : plural}`;

  useEffect(() => {
    rowOrder.current = [];
    setOpenSeries(undefined);
    setDrafts([]);
  }, [keys]);

  useLayoutEffect(() => {
    if (!followed) return;
    const row =
      editorRef.current?.querySelector<HTMLElement>(`[${LINE_ROW}="${followed.lineId}"]`) ?? null;
    if (followed.part === 'name') focusItem(row);
    else row?.querySelector('input')?.focus();
  }, [followed]);

  const writtenCard = () =>
    useWorkbenchStore.getState().protocol.plateMaps.find(candidate => candidate.id === card.id);

  const followRow = ({ lineId, row, draft }: EditorRow) => {
    const otherDrafts = shownDrafts.filter(other => other !== draft);
    const written = writtenCard();
    const heldIds = written ? wellRows(written, keyList).map(({ line }) => line?.id) : [];
    if (heldIds.includes(lineId)) return setDrafts(otherDrafts);
    const joinedId = heldIds.find(id => !rows.some(shown => shown.lineId === id));
    if (joinedId !== undefined) {
      setFollowed({ lineId: joinedId, part: 'text' });
      setOpenSeries(open => (open?.lineId === lineId ? { ...open, lineId: joinedId } : open));
      return setDrafts(otherDrafts);
    }
    const emptied = draft ?? row.line;
    if (emptied) setDrafts([...otherDrafts, emptied]);
  };

  const writeRow = (target: EditorRow, change: (draft: PlateMap, protocol: Protocol) => void) => {
    const { draft: pending } = target;
    updatePlateMap((draft, protocol) => {
      if (pending && !draft.lines.some(line => line.id === pending.id)) {
        draft.lines.push({ ...structuredClone(pending), values: [] });
      }
      change(draft, protocol);
    });
    followRow(target);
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

  const isUnitMissing = (row: WellRow, series: ProtocolSeries | undefined) => {
    if (series) return 'top' in series && !seriesUnit(series, board);
    const isBareNumber =
      !row.isAmountMixed && !row.unit && readNumber(row.amount.trim()) !== undefined;
    return isBareNumber && !row.heldValues.some(value => isCellsValue(protocol, value));
  };

  const swatchOf = (values: readonly LineValue[], lineId: string): WellSwatch | undefined => {
    const [held, ...others] = values;
    if (!held || others.length) return undefined;
    const instanceName = namedTarget(protocol, held, held.text)?.instance?.name.trim();
    const role = layers.find(layer => layer.line.id === lineId)?.role;
    const kind = role && indicatorKindOf(role);
    return {
      valueId: held.id,
      kind: kind ?? 'fill',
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

  const nameRow = (target: EditorRow, name: string) => {
    const nameKey = normalizeMaterialKey(name);
    const heldNamed = rows.find(
      other =>
        other.lineId !== target.lineId &&
        !!nameKey &&
        normalizeMaterialKey(other.row.line?.name ?? other.draft?.name ?? '') === nameKey
    );
    if (heldNamed) {
      setFollowed({ lineId: heldNamed.lineId, part: 'name' });
      if (target.draft) setDrafts(shownDrafts.filter(draft => draft !== target.draft));
      return;
    }
    const existing = lineNamed(card, keyList, name);
    if (target.draft) {
      if (existing) setFollowed({ lineId: existing.id, part: 'name' });
      const named = existing ?? { ...target.draft, name: name.trim() };
      setDrafts(shownDrafts.map(draft => (draft === target.draft ? named : draft)));
      return;
    }
    updatePlateMap(draft =>
      existing
        ? moveWellsToLine(draft, keyList, target.lineId, existing.id)
        : renameLine(draft, target.lineId, name)
    );
    const lines = writtenCard()?.lines ?? [];
    const isMergedAway = !lines.some(line => line.id === target.lineId);
    const landed =
      existing ??
      (isMergedAway
        ? lines.find(line => normalizeMaterialKey(line.name) === normalizeMaterialKey(name))
        : undefined);
    if (landed) setFollowed({ lineId: landed.id, part: 'name' });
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
    const painted = writtenCard();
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
      onBlur={event => {
        const goingTo = event.relatedTarget;
        const isLeavingRow =
          goingTo instanceof Element && lineRowOf(goingTo) !== lineRowOf(event.target);
        if (isLeavingRow) setFollowed(undefined);
      }}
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
      <WorkbenchWellControlField
        control={heldControl}
        isMixed={isControlMixed}
        suggestionsFor={typed =>
          controlSuggestions(
            protocol,
            memory,
            {
              card,
              keys: sheetKeys,
              hint: tab.kind === 'plate' ? 'on this plate' : `on these ${plural}`,
            },
            typed
          )
        }
        onNameType={name =>
          updatePlateMap((draft, protocolDraft) =>
            typeWellsControl(protocolDraft, draft, keyList, name)
          )
        }
        onNameLeave={name => {
          updatePlateMap((draft, protocolDraft) =>
            setWellsControl(protocolDraft, draft, keyList, name)
          );
          if (name.trim()) rememberControlName(name);
        }}
        onClear={() =>
          updatePlateMap((draft, protocolDraft) =>
            setWellsControl(protocolDraft, draft, keyList, '')
          )
        }
        onRecolor={color =>
          heldControl && updateProtocol(draft => recolorControl(draft, heldControl.id, color))
        }
      />
      {rows.map(target => {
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
        const swatch = swatchOf(row.heldValues, lineId);
        return (
          <div
            key={lineId}
            data-focus-item
            {...{ [LINE_ROW]: lineId }}
            className="flex flex-col gap-2"
          >
            <WorkbenchWellLineRow
              words={words}
              knownNames={knownNames}
              row={row}
              instancePick={picked?.pick}
              swatch={swatch}
              lineName={row.line?.name ?? draft?.name ?? ''}
              lineOffers={offeredNames(lineId)}
              wellsHolding={
                row.line && row.wellCount < keys.size
                  ? `in ${row.wellCount} of ${keys.size} ${plural}`
                  : undefined
              }
              textPlaceholder={target === rows[0] ? `What's in ${here}` : 'Another line'}
              seriesText={
                series && seriesSummary(series, card.seriesDirections[row.seriesId ?? ''], board)
              }
              isUnitMissing={isUnitMissing(row, series)}
              autoRole={layers.find(layer => layer.line.id === lineId)?.role}
              showsRole={sheet.isPlate}
              canRemove={!draft && rows.length > 1}
              inputRef={lineId === firstLineId ? focusOnMount : undefined}
              sharedName={sharedName}
              ratio={row.line && ratioRow(card, seriesById, keyList, row.line, board)}
              onTextChange={text => {
                if (!text.trim()) onEmptyName(lineId);
                edit(change => setWellsText(change, keyList, lineId, text));
              }}
              onRenameLine={name => nameRow(target, name)}
              onPartnerChange={partnerId =>
                updatePlateMap(change => setRatioPartner(change, lineId, partnerId))
              }
              onRenameEverywhere={() =>
                started &&
                updatePlateMap(change => renameLineValue(change, started.valueId, row.text))
              }
              onAmountChange={amount =>
                edit(change => setWellsAmount(change, keyList, lineId, amount))
              }
              onAmountBlur={() => updateProtocol(change => countBareNumbersAsCells(change))}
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
        onClick={() => setDrafts([...shownDrafts, newLine(createId())])}
      >
        <Plus aria-hidden className={ADD_ICON} />
        Add line
      </button>
    </div>,
    document.body
  );
}

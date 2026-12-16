import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  colorLinesOf,
  type PlateMap,
  type PlateMapCard,
  withGreekLetters,
  isWellUsed,
} from '@odysseus/shared-schemas';

import { RestingTooltipProvider } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useElementWidth } from '../../../../hooks/useElementWidth';
import { CARD_ID_ATTRIBUTE } from '../../../../hooks/useShowCard';
import { useUpdateCard } from '../../../../hooks/useUpdateCard';
import { useWorkbenchData } from '../../../../hooks/useWorkbenchSlice';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { APP_ROOT_ID } from '../../../../utils/dom/appRoot';
import { createId } from '../../../../utils/ids/createId';
import { instanceSummaries } from '../../../../utils/materials/materialInstances';
import { labwareLabelInGroup } from '../../../../utils/plateMap/labwareCatalog';
import { otherLabwareScaleFor, wellSizeFor } from '../../../../utils/plateMap/labwareSizing';
import { indicatorWidthPad } from '../../../../utils/plateMap/plateGeometry';
import {
  controlIndicators,
  lineLayers,
  plateIndicators,
  plateCaptions,
} from '../../../../utils/plateMap/plateLayers';
import { plateMapCounts } from '../../../../utils/plateMap/plateMapNames';
import {
  activeTabOf,
  plateNameOf,
  sheetOf,
  otherLabwareKinds,
  otherLabwareTabNameOf,
  tabOfWell,
  tabWords,
  plateMapTabs,
} from '../../../../utils/plateMap/plateMapTabs';
import { replicatesShownAsOne } from '../../../../utils/plateMap/replicatesShownAsOne';
import {
  canPoolReplicates,
  canPoolSamples,
  canUnpool,
  poolReplicates,
  poolSamples,
  stainSamples,
  unpool,
} from '../../../../utils/plateMap/stainLayout';
import { stainedWellCounts, plateStains, stainWells } from '../../../../utils/plateMap/stainSide';
import { setWellsText, startingLineId } from '../../../../utils/plateMap/wellEdits';
import { selectionName } from '../../../../utils/plateMap/wellSelection';

import { selectionBox } from './selectionBox';
import { useConfirmation } from './useConfirmation';
import { useLabwareChanges } from './useLabwareChanges';
import { usePlateMapBoard } from './usePlateMapBoard';
import { useUpdatePlateMap } from './useUpdatePlateMap';
import { useWellEditSession } from './useWellEditSession';
import { useWellKeyboard } from './useWellKeyboard';
import { useWellSelection } from './useWellSelection';
import { WorkbenchOtherLabwareList } from './WorkbenchOtherLabwareList';
import { WorkbenchPlateContextMenu, type StainPooling } from './WorkbenchPlateContextMenu';
import { WorkbenchPlateLegendSection } from './WorkbenchPlateLegendSection';
import { WorkbenchPlateMapControls, type PlateMapTabLabel } from './WorkbenchPlateMapControls';
import { WorkbenchPlateStainLegend } from './WorkbenchPlateStainLegend';
import { WorkbenchPlateTable } from './WorkbenchPlateTable';
import { WorkbenchWellEditorPanel } from './WorkbenchWellEditorPanel';

import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';

interface WorkbenchPlateMapPanelProps {
  card: PlateMapCard;
  plateMap: ShownPlateMap;
}

const APP_HEADER = '.app-header';

interface EditorOpening {
  generation: number;
  freshLineId: string;
}

export function WorkbenchPlateMapPanel({ card, plateMap }: WorkbenchPlateMapPanelProps) {
  const board = usePlateMapBoard();
  const seriesById = useWorkbenchStore(state => state.protocol.series);
  const controls = useWorkbenchStore(state => state.protocol.controls);
  const summaries = useWorkbenchData(state => instanceSummaries(state.protocol));
  const updateDisplay = useUpdateCard(card);
  const bodyRef = useRef<HTMLDivElement>(null);
  const wellsRef = useRef<HTMLDivElement>(null);
  const roomWidth = useElementWidth(bodyRef);
  const tabs = useMemo(() => plateMapTabs(plateMap), [plateMap]);
  const tab = useMemo(() => activeTabOf(plateMap), [plateMap]);
  const sheet = useMemo(() => sheetOf(plateMap, tab), [plateMap, tab]);
  const words = tabWords(plateMap, tab);
  const isStain = plateMap.side === 'stain';
  const panels = useWorkbenchStore(state => state.protocol.flowCytometryPanels);
  const stains = useMemo(() => plateStains(panels), [panels]);
  const stainById = useMemo(() => new Map(stains.map(stain => [stain.id, stain])), [stains]);
  const colorLines = useMemo(() => colorLinesOf(plateMap), [plateMap]);
  const layers = useMemo(
    () => lineLayers(plateMap, seriesById, colorLines, board),
    [plateMap, seriesById, colorLines, board]
  );
  const captions = useMemo(() => plateCaptions(layers), [layers]);
  const density =
    tab.kind === 'plate' ? wellSizeFor(tab.plate.labware, roomWidth, sheet.cols).density : 'roomy';
  const printsInWells = density !== 'tiny';
  const indicators = useMemo(
    () =>
      sheet.isPlate
        ? [
            ...plateIndicators(plateMap, seriesById, sheet, layers, controls, board, printsInWells),
            ...(density === 'roomy' ? [] : controlIndicators(plateMap, controls, sheet)),
          ]
        : [],
    [plateMap, seriesById, controls, sheet, layers, board, printsInWells, density]
  );
  const stainCounts = useMemo(() => stainedWellCounts([plateMap]), [plateMap]);
  const updatePlateMap = useUpdatePlateMap(plateMap.id);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const recolorStain = (stainId: string, color: string) =>
    updateProtocol(draft => {
      for (const panel of draft.flowCytometryPanels) {
        const stain = panel.stains.find(candidate => candidate.id === stainId);
        if (stain) stain.color = color;
      }
    });
  const [editor, setEditor] = useState<EditorOpening>();
  const closeEditor = useCallback(() => setEditor(undefined), []);
  const focusWells = useCallback(() => wellsRef.current?.focus({ preventScroll: true }), []);
  const leaveEditor = useCallback(() => {
    focusWells();
    closeEditor();
  }, [focusWells, closeEditor]);
  const openEditorOn = (freshLineId: string) =>
    setEditor(current => ({ generation: (current?.generation ?? 0) + 1, freshLineId }));
  const focusEditor = () => openEditorOn(createId());
  const samples = useMemo(
    () => (isStain ? stainSamples(plateMap, sheet) : undefined),
    [plateMap, sheet, isStain]
  );
  const shownAsOne = useMemo(
    () => replicatesShownAsOne(plateMap, seriesById, sheet, board, samples),
    [plateMap, seriesById, sheet, board, samples]
  );
  const selection = useWellSelection(sheet, tab.id, closeEditor);
  const [pendingSelection, setPendingSelection] = useState<{ tabId: string; keys: string[] }>();
  const { selectKeys } = selection;
  useEffect(() => {
    if (pendingSelection?.tabId !== tab.id) return;
    selectKeys(pendingSelection.keys);
    setPendingSelection(undefined);
  }, [pendingSelection, tab.id, selectKeys]);
  const selectWells = (keys: readonly string[]) => {
    const tabsHolding = keys.flatMap(key => tabOfWell(plateMap, key) ?? []);
    const target = tabsHolding.find(each => each.id === tab.id) ?? tabsHolding[0];
    if (!target) return;
    closeEditor();
    if (target.id !== tab.id)
      updateDisplay(draft => {
        draft.activeTabId = target.id;
      });
    setPendingSelection({
      tabId: target.id,
      keys: keys.filter(key => tabOfWell(plateMap, key)?.id === target.id),
    });
  };
  const { startedNames, startBeforeTyping, forgetStartedName } = useWellEditSession(
    plateMap.id,
    selection.keys,
    editor !== undefined
  );

  const openEditorWith = (seedText?: string) => {
    if (seedText === undefined) return focusEditor();
    const keys = [...selection.keys];
    const freshLineId = createId();
    const firstLineId = startingLineId(plateMap, keys) ?? freshLineId;
    startBeforeTyping();
    updatePlateMap(draft => setWellsText(draft, keys, firstLineId, seedText));
    openEditorOn(freshLineId);
  };

  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number }>();
  const openMenu = (key: string, at: { x: number; y: number }) => {
    closeEditor();
    const position = sheet.positions.find(candidate => candidate.key === key);
    if (position) selection.openAt(position);
    setMenuPosition(at);
  };
  const openMenuOnSelection = () => {
    const box = wellsRef.current && selectionBox(wellsRef.current, selection.keys);
    if (!box) return;
    closeEditor();
    setMenuPosition({
      x: Math.min(box.left, window.innerWidth),
      y: Math.min(box.bottom, window.innerHeight),
    });
  };
  const closeMenu = () => {
    focusWells();
    setMenuPosition(undefined);
  };

  const { confirmation, ask, dismiss } = useConfirmation();
  const {
    onKeyDown,
    onContextMenu,
    clearSelected,
    clearTab,
    canClearTab,
    copySelected,
    cutSelected,
    paste,
    canPaste,
    cutKeys,
    copiedKeys,
  } = useWellKeyboard(plateMap, tab, sheet, selection, ask, openEditorWith, openMenuOnSelection);
  const labwareChanges = useLabwareChanges(card, plateMap, tab, ask);

  const openWell = (key: string) => {
    const position = sheet.positions.find(candidate => candidate.key === key);
    if (position) selection.openAt(position);
    if (!isStain) focusEditor();
  };

  const stainSelected = (stainId: string | undefined) =>
    updatePlateMap(draft => stainWells(draft, selection.keys, stainId));

  const fillUnassigned = (stainId: string) =>
    updatePlateMap(draft =>
      stainWells(
        draft,
        sheet.positions
          .map(position => position.key)
          .filter(key => samples?.get(key)?.length && !plateMap.stain[key]),
        stainId
      )
    );

  const regroupSelected = (edit: (draft: PlateMap) => string[]) => () => {
    let regrouped: string[] = [];
    updatePlateMap(draft => {
      regrouped = edit(draft);
    });
    selection.selectKeys(regrouped);
  };

  const poolingFor = (wells: NonNullable<typeof samples>): StainPooling => {
    const keys = selection.keys;
    return {
      poolCount: [...keys].filter(key => wells.get(key)?.length).length,
      onPoolSamples: canPoolSamples(sheet, wells, keys)
        ? regroupSelected(draft => poolSamples(draft, sheet, keys))
        : undefined,
      onPoolReplicates: canPoolReplicates(plateMap, seriesById, sheet, wells, keys, board)
        ? regroupSelected(draft => poolReplicates(draft, seriesById, sheet, keys, board))
        : undefined,
      onUnpool: canUnpool(wells, keys)
        ? regroupSelected(draft => unpool(draft, sheet, keys))
        : undefined,
    };
  };

  useEffect(() => {
    if (!selection.keys.size) setEditor(undefined);
  }, [selection.keys.size]);

  const hasSelection = selection.keys.size > 0;
  const clearSelection = selection.clear;
  useEffect(() => {
    if (!hasSelection) return;
    const cardElement = bodyRef.current?.closest(`[${CARD_ID_ATTRIBUTE}]`);
    const appRoot = document.getElementById(APP_ROOT_ID);
    const clearOnClickAway = (event: PointerEvent) => {
      const { target } = event;
      // PITFALL: the well editor, menus and dialogs are portaled outside the app root, so clicks in them never count as clicking away.
      const isAway =
        target instanceof Element &&
        appRoot?.contains(target) &&
        !cardElement?.contains(target) &&
        !target.closest(APP_HEADER);
      if (!isAway) return;
      // PITFALL: closing the editor removes a box still being typed in without a blur, which would drop its text.
      (document.activeElement as HTMLElement | null)?.blur();
      clearSelection();
    };
    document.addEventListener('pointerdown', clearOnClickAway, true);
    return () => document.removeEventListener('pointerdown', clearOnClickAway, true);
  }, [hasSelection, clearSelection]);

  useEffect(() => {
    if (!isStain) return;
    setEditor(undefined);
    setMenuPosition(undefined);
  }, [isStain]);

  const tabLabels = tabs.map(
    (candidate): PlateMapTabLabel =>
      candidate.kind === 'plate'
        ? {
            id: candidate.id,
            name: plateNameOf(plateMap, candidate.plate),
            kind: labwareLabelInGroup(candidate.plate.labware),
            ownName: candidate.plate.name,
            format: candidate.plate.labware,
          }
        : {
            id: candidate.id,
            name: otherLabwareTabNameOf(plateMap),
            kind: otherLabwareKinds(plateMap),
            ownName: plateMap.otherLabwareTabName ?? '',
          }
  );

  const renameTab = (tabId: string, typed: string) => {
    const name = withGreekLetters(typed.trim());
    updatePlateMap(draft => {
      const plate = draft.plates.find(({ id }) => id === tabId);
      if (plate) plate.name = name;
      else draft.otherLabwareTabName = name || undefined;
    });
  };

  return (
    <RestingTooltipProvider>
      <div ref={bodyRef} className="flex flex-col gap-2 px-3 pb-1">
        <WorkbenchPlateMapControls
          card={plateMap}
          tabs={tabLabels}
          activeId={tab.id}
          onShowTab={id =>
            updateDisplay(draft => {
              draft.activeTabId = id;
            })
          }
          onRenameTab={renameTab}
          onRemovePlate={labwareChanges.removePlate}
          onChangeFormat={labwareChanges.changePlateFormat}
          onRemovePlateMap={labwareChanges.removePlateMap}
          canClearTab={canClearTab}
          onClearTab={clearTab}
          onToggleReplicatesAsOne={() =>
            updateDisplay(draft => {
              draft.showsReplicatesAsOne = !draft.showsReplicatesAsOne;
            })
          }
          onSetCount={labwareChanges.setCount}
          onDuplicate={labwareChanges.duplicateTab}
          editLabel={
            selection.keys.size && !editor && !isStain
              ? selectionName(sheet, selection.keys) || `${selection.keys.size} selected`
              : undefined
          }
          onEdit={focusEditor}
        />
        {captions.length > 0 && !isStain && (
          <p className="text-body-sm text-muted-foreground">
            Every {words.noun}: <b className="text-foreground">{captions.join(' · ')}</b>
          </p>
        )}
        {roomWidth > 0 &&
          (tab.kind === 'plate' ? (
            <WorkbenchPlateTable
              card={plateMap}
              sheet={sheet}
              colorLines={colorLines}
              layers={layers}
              indicators={indicators}
              size={wellSizeFor(
                tab.plate.labware,
                roomWidth - indicatorWidthPad(indicators),
                sheet.cols
              )}
              board={board}
              instanceSummaries={summaries}
              selection={selection}
              shownAsOne={shownAsOne}
              stains={stainById}
              stainSamples={samples}
              cutKeys={cutKeys}
              copiedKeys={copiedKeys}
              wellsRef={wellsRef}
              onKeyDown={onKeyDown}
              onContextMenu={onContextMenu}
              onOpenWell={openWell}
              onOpenMenu={openMenu}
            />
          ) : (
            <WorkbenchOtherLabwareList
              card={plateMap}
              sheet={sheet}
              colorLines={colorLines}
              layers={layers}
              scale={otherLabwareScaleFor(plateMap, roomWidth)}
              board={board}
              instanceSummaries={summaries}
              selection={selection}
              stains={stainById}
              stainSamples={samples}
              cutKeys={cutKeys}
              copiedKeys={copiedKeys}
              wellsRef={wellsRef}
              onKeyDown={onKeyDown}
              onContextMenu={onContextMenu}
              onOpenWell={openWell}
              onOpenMenu={openMenu}
            />
          ))}
        {isStain ? (
          <WorkbenchPlateStainLegend
            stains={stains}
            counts={stainCounts}
            hasSelection={selection.keys.size > 0}
            words={words}
            onPick={stainSelected}
            onFillUnassigned={fillUnassigned}
            onRecolor={recolorStain}
          />
        ) : (
          <WorkbenchPlateLegendSection
            card={plateMap}
            layers={layers}
            counts={plateMapCounts(plateMap)}
            onSelectWells={selectWells}
          />
        )}
        {editor && !isStain && selection.keys.size > 0 && (
          <WorkbenchWellEditorPanel
            key={editor.generation}
            freshLineId={editor.freshLineId}
            card={plateMap}
            tab={tab}
            sheet={sheet}
            keys={selection.keys}
            startedNames={startedNames}
            onEmptyName={forgetStartedName}
            layers={layers}
            wellsRef={wellsRef}
            onClear={() => clearSelected(focusEditor)}
            onClose={leaveEditor}
          />
        )}
        <WorkbenchPlateContextMenu
          menuPosition={menuPosition}
          hasFilledSelection={[...selection.keys].some(key =>
            samples
              ? plateMap.stain[key] !== undefined || !!samples.get(key)?.length
              : isWellUsed(plateMap, key)
          )}
          canPaste={!!menuPosition && canPaste()}
          pooling={menuPosition && samples ? poolingFor(samples) : undefined}
          onClose={closeMenu}
          onEdit={isStain ? undefined : focusEditor}
          onCopy={copySelected}
          onCut={cutSelected}
          onPaste={paste}
          onClear={clearSelected}
        />
        <ConfirmDialog
          isOpen={!!confirmation}
          variant="danger"
          title={confirmation?.title ?? ''}
          message={confirmation?.message ?? ''}
          confirmText={confirmation?.confirmText}
          onConfirm={() => confirmation?.onConfirm()}
          onCancel={dismiss}
        />
      </div>
    </RestingTooltipProvider>
  );
}

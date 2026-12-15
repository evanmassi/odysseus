import { useMemo, type KeyboardEvent, type MouseEvent, type RefObject } from 'react';

import { useStructuralSharing } from '../../../../hooks/useStructuralSharing';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { OTHER_LABWARE } from '../../../../utils/plateMap/labwareCatalog';
import { SHAPE_METRICS } from '../../../../utils/plateMap/labwareSizing';
import { controlAt } from '../../../../utils/plateMap/plateControls';
import { sharedByAll, type StainSamples } from '../../../../utils/plateMap/stainLayout';
import { dimmedForStain, type PlateStain } from '../../../../utils/plateMap/stainSide';
import { controlWellLine, wellColors, wellLine } from '../../../../utils/plateMap/wellContents';

import { pressWellsGrid, useWellPointerActions } from './useWellPointerActions';
import { WellTooltipSourceContext } from './wellTooltipSource';
import { WorkbenchOtherLabwareButton, type OtherLabwareView } from './WorkbenchOtherLabwareButton';

import type { WellSelection } from './useWellSelection';
import type { SolvedBoard } from '../../../../utils/formulas/boardCalculation';
import type { InstanceSummaries } from '../../../../utils/materials/materialInstances';
import type { LineLayer } from '../../../../utils/plateMap/plateLayers';
import type { PlateMapSheet } from '../../../../utils/plateMap/plateMapTabs';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type { PlateLine } from '@odysseus/shared-schemas';

interface WorkbenchOtherLabwareListProps {
  card: ShownPlateMap;
  sheet: PlateMapSheet;
  colorLines: readonly PlateLine[];
  layers: readonly LineLayer[];
  scale: number;
  board: SolvedBoard;
  instanceSummaries: InstanceSummaries;
  selection: WellSelection;
  stains: ReadonlyMap<string, PlateStain>;
  stainSamples: StainSamples | undefined;
  cutKeys: ReadonlySet<string>;
  copiedKeys: ReadonlySet<string>;
  wellsRef: RefObject<HTMLDivElement>;
  onKeyDown: (event: KeyboardEvent) => void;
  onContextMenu: (event: MouseEvent) => void;
  onOpenWell: (key: string) => void;
  onOpenMenu: (key: string, at: { x: number; y: number }) => void;
}

export function WorkbenchOtherLabwareList({
  card,
  sheet,
  colorLines,
  layers,
  scale,
  board,
  instanceSummaries,
  selection,
  stains,
  stainSamples,
  cutKeys,
  copiedKeys,
  wellsRef,
  onKeyDown,
  onContextMenu,
  onOpenWell,
  onOpenMenu,
}: WorkbenchOtherLabwareListProps) {
  const actions = useWellPointerActions(sheet, selection, onOpenWell, onOpenMenu);
  const seriesById = useWorkbenchStore(state => state.protocol.series);
  const controls = useWorkbenchStore(state => state.protocol.controls);
  const labwareRowViews = useMemo(
    () =>
      card.otherLabware.map((set, row) => {
        const labware = OTHER_LABWARE[set.labware];
        const width = SHAPE_METRICS[labware.shape].width * labware.scale * scale;
        return {
          id: set.id,
          labware: sheet.positions
            .filter(position => position.row === row)
            .map((position): OtherLabwareView => {
              const wells = stainSamples?.get(position.key) ?? [position.key];
              const stain = stainSamples && stains.get(card.stain[position.key] ?? '');
              const control = sharedByAll(wells, well => controlAt(controls, card, well));
              const colors =
                sharedByAll(wells, well =>
                  wellColors(card, seriesById, well, colorLines, controls)
                ) ?? [];
              const stainLook = stain ? 'stained' : wells.length ? 'unassigned' : undefined;
              const heading = [
                labware.label,
                wells.length > 1 && `pooled ×${wells.length}`,
                stainLook && (stain?.name ?? 'no stain assigned'),
              ];
              return {
                key: position.key,
                shape: labware.shape,
                width,
                sizeLabel: labware.short,
                tooltipHeading: stainSamples ? heading.filter(Boolean).join(' · ') : labware.label,
                lines: control
                  ? [controlWellLine(control)]
                  : card.lines.flatMap(line => {
                      const shown = sharedByAll(wells, well =>
                        wellLine(card, seriesById, well, line, board)
                      );
                      return shown ? [shown] : [];
                    }),
                colors: stainSamples ? colors.map(dimmedForStain) : colors,
                stainLook: stainSamples ? stainLook : undefined,
                wellBorderColor: stain?.color,
                poolSize: wells.length > 1 ? wells.length : undefined,
                isCut: cutKeys.has(position.key),
                isCopied: copiedKeys.has(position.key),
              };
            }),
        };
      }),
    [
      card,
      seriesById,
      controls,
      sheet,
      colorLines,
      scale,
      board,
      stains,
      stainSamples,
      cutKeys,
      copiedKeys,
    ]
  );
  const labwareRows = useStructuralSharing(labwareRowViews);
  const tooltipSource = useMemo(
    () => ({ card, seriesById, controls, sheet, layers, board, instanceSummaries, stains }),
    [card, seriesById, controls, sheet, layers, board, instanceSummaries, stains]
  );

  return (
    <WellTooltipSourceContext.Provider value={tooltipSource}>
      <div
        ref={wellsRef}
        role="grid"
        aria-label="Labware"
        data-focus="wells"
        aria-multiselectable
        className="flex select-none flex-wrap items-end gap-x-8 gap-y-5 outline-none"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onContextMenu={onContextMenu}
        onPointerDown={event => pressWellsGrid(event, selection.clear)}
      >
        {labwareRows.map(labwareRow => (
          <div
            key={labwareRow.id}
            role="row"
            className="flex flex-wrap items-end gap-x-3.5 gap-y-4"
          >
            {labwareRow.labware.map(view => (
              <WorkbenchOtherLabwareButton
                key={view.key}
                view={view}
                isSelected={selection.shownKeys.has(view.key)}
                actions={actions}
              />
            ))}
          </div>
        ))}
      </div>
    </WellTooltipSourceContext.Provider>
  );
}

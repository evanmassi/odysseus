import {
  useMemo,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react';

import { isWellFilled } from '@odysseus/shared-schemas';

import { syncSelectionGlow } from '@shared/utils/syncSelectionGlow';

import { useStructuralSharing } from '../../../../hooks/useStructuralSharing';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { controlAt } from '../../../../utils/plateMap/plateControls';
import {
  indicatorShapes,
  plateGeometry,
  plateHeight,
  plateWidth,
  type PlateGeometry,
} from '../../../../utils/plateMap/plateGeometry';
import { wellStripes } from '../../../../utils/plateMap/plateLayers';
import { type PlateMapSheet } from '../../../../utils/plateMap/plateMapTabs';
import {
  isRearranged,
  sharedByAll,
  type StainSamples,
} from '../../../../utils/plateMap/stainLayout';
import { dimmedForStain, type PlateStain } from '../../../../utils/plateMap/stainSide';
import {
  colorLinesAt,
  controlWellLine,
  wellColors,
  wellLine,
} from '../../../../utils/plateMap/wellContents';
import { rowLetter } from '../../../../utils/plateMap/wellKeys';
import { selectionName } from '../../../../utils/plateMap/wellSelection';

import { pressWellsGrid, useWellPointerActions } from './useWellPointerActions';
import { pressModifiers } from './useWellSelection';
import { WellTooltipSourceContext } from './wellTooltipSource';
import {
  PART_SEPARATOR,
  WorkbenchPlateWellButton,
  WHOLE_WELL,
  type PlateWellView,
  type WellMarks,
} from './WorkbenchPlateWellButton';

import type { WellSelection } from './useWellSelection';
import type { SolvedBoard } from '../../../../utils/formulas/boardCalculation';
import type { InstanceSummaries } from '../../../../utils/materials/materialInstances';
import type { WellSize } from '../../../../utils/plateMap/labwareSizing';
import type { LineLayer, PlateIndicator } from '../../../../utils/plateMap/plateLayers';
import type { ReplicatesShownAsOne } from '../../../../utils/plateMap/replicatesShownAsOne';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type { PlateLine } from '@odysseus/shared-schemas';

interface WorkbenchPlateTableProps {
  card: ShownPlateMap;
  sheet: PlateMapSheet;
  colorLines: readonly PlateLine[];
  layers: readonly LineLayer[];
  indicators: PlateIndicator[];
  size: WellSize;
  board: SolvedBoard;
  instanceSummaries: InstanceSummaries;
  selection: WellSelection;
  shownAsOne: ReplicatesShownAsOne;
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

const marksOf = (view: PlateWellView, keys: ReadonlySet<string>): WellMarks => {
  const wellKeys = view.replicateGroup?.keys ?? [view.key];
  const parts = wellKeys.filter(key => keys.has(key));
  if (!parts.length) return undefined;
  return parts.length === wellKeys.length ? WHOLE_WELL : parts.join(PART_SEPARATOR);
};

const HEADER =
  'flex items-center justify-center gap-1 font-mono text-label-2xs text-muted-foreground transition-colors hover:text-primary';
const TAG_TEXT = '#11141a';

interface IndicatorOverlayProps {
  indicators: PlateIndicator[];
  geometry: PlateGeometry;
  isDimmed: boolean;
}

const AREA_FILL = 0.09;
const AREA_EDGE = 0.75;

const shaded = (opacity: number, shade: number) => (opacity * shade) / 100;

function IndicatorOverlay({ indicators, geometry, isDimmed }: IndicatorOverlayProps) {
  const shapes = indicatorShapes(indicators, geometry);
  return (
    <svg
      aria-hidden
      className={`pointer-events-none absolute left-0 top-0 text-label-2xs ${isDimmed ? 'opacity-40' : ''}`}
      width={plateWidth(geometry)}
      height={plateHeight(geometry)}
    >
      {shapes.areas.map(({ fill, edge, color, shade }, index) => (
        <g key={`area-${index}`}>
          <path d={fill} fill={color} fillOpacity={shaded(AREA_FILL, shade)} />
          <path
            d={edge}
            fill="none"
            stroke={color}
            strokeOpacity={shaded(AREA_EDGE, shade)}
            strokeWidth={1.2}
          />
        </g>
      ))}
      {shapes.rings.map(({ color, shade, ...box }, index) => (
        <rect
          key={`ring-${index}`}
          {...box}
          fill="none"
          stroke={color}
          strokeOpacity={shaded(1, shade)}
          strokeWidth={1.8}
        />
      ))}
      {shapes.tags.map(({ x, y, width, text, color }, index) => (
        <g key={`tag-${index}`}>
          <rect x={x} y={y - 9} width={width} height={15} fill={color} />
          <text x={x + 6} y={y + 2} fill={TAG_TEXT}>
            {text}
          </text>
        </g>
      ))}
      {shapes.wellTags.map(({ x, y, text, color }, index) => (
        <text
          key={`well-tag-${index}`}
          x={x}
          y={y}
          fill={color}
          stroke={TAG_TEXT}
          strokeWidth={3}
          paintOrder="stroke"
          className="font-semibold"
        >
          {text}
        </text>
      ))}
      {shapes.topBrackets.map(({ path, x, y, text, color, shade }, index) => (
        <g key={`top-${index}`}>
          <path
            d={path}
            fill="none"
            stroke={color}
            strokeOpacity={shaded(1, shade)}
            strokeWidth={1.4}
          />
          <text x={x} y={y} textAnchor="middle" fill={color}>
            {text}
          </text>
        </g>
      ))}
      {shapes.leftBrackets.map(({ path, x, y, text, color, shade }, index) => (
        <g key={`left-${index}`}>
          <path
            d={path}
            fill="none"
            stroke={color}
            strokeOpacity={shaded(1, shade)}
            strokeWidth={1.4}
          />
          <text transform={`translate(${x} ${y}) rotate(-90)`} textAnchor="middle" fill={color}>
            {text}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function WorkbenchPlateTable({
  card,
  sheet,
  colorLines,
  layers,
  indicators,
  size,
  board,
  instanceSummaries,
  selection,
  shownAsOne,
  stains,
  stainSamples,
  cutKeys,
  copiedKeys,
  wellsRef,
  onKeyDown,
  onContextMenu,
  onOpenWell,
  onOpenMenu,
}: WorkbenchPlateTableProps) {
  const actions = useWellPointerActions(sheet, selection, onOpenWell, onOpenMenu);
  const seriesById = useWorkbenchStore(state => state.protocol.series);
  const controls = useWorkbenchStore(state => state.protocol.controls);
  const views = useMemo(() => {
    const shownLineAt = (key: string) => {
      const control = controlAt(controls, card, key);
      if (control) return controlWellLine(control);
      const [line, ...others] = colorLinesAt(card, key, colorLines);
      return line && !others.length ? wellLine(card, seriesById, key, line, board) : undefined;
    };
    const colorsAt = (key: string) => wellColors(card, key, colorLines, controls);
    return sheet.positions.flatMap((position): PlateWellView[] => {
      const replicateGroup = shownAsOne.anchors.get(position.key);
      if (!replicateGroup && shownAsOne.covered.has(position.key)) return [];
      const where = replicateGroup
        ? `${selectionName(sheet, new Set(replicateGroup.keys))} · ${replicateGroup.keys.length} wells`
        : position.label;
      const place = {
        key: position.key,
        row: position.row,
        col: position.col,
        replicateGroup,
      };
      if (!stainSamples) {
        return [
          {
            ...place,
            tooltipHeading: where,
            shownLine: shownLineAt(position.key),
            isFilled: isWellFilled(card, position.key),
            colors: colorsAt(position.key),
            stripes: wellStripes(card, position.key, layers),
            stainLook: undefined,
            wellBorderColor: undefined,
            poolSize: undefined,
          },
        ];
      }
      const wells = stainSamples.get(position.key) ?? [];
      const isInUse = wells.length > 0;
      const stain = stains.get(card.stain[position.key] ?? '');
      const heading = [
        where,
        wells.length > 1 && `pooled ×${wells.length}`,
        (stain !== undefined || isInUse) && (stain?.name ?? 'no stain assigned'),
      ];
      return [
        {
          ...place,
          tooltipHeading: heading.filter(Boolean).join(' · '),
          shownLine: sharedByAll(wells, shownLineAt),
          isFilled: isInUse,
          colors: (sharedByAll(wells, colorsAt) ?? []).map(part => part && dimmedForStain(part)),
          stripes: (sharedByAll(wells, well => wellStripes(card, well, layers)) ?? []).map(
            stripe => stripe && dimmedForStain(stripe)
          ),
          stainLook: stain ? 'stained' : isInUse ? 'unassigned' : undefined,
          wellBorderColor: stain?.color,
          poolSize: wells.length > 1 ? wells.length : undefined,
        },
      ];
    });
  }, [
    card,
    seriesById,
    controls,
    sheet,
    colorLines,
    layers,
    board,
    shownAsOne,
    stains,
    stainSamples,
  ]);
  const wells = useStructuralSharing(views);
  const isStainSide = card.side === 'stain';
  const tooltipSource = useMemo(
    () => ({ card, seriesById, controls, sheet, layers, board, instanceSummaries, stains }),
    [card, seriesById, controls, sheet, layers, board, instanceSummaries, stains]
  );
  const showsAssayIndicators = !isStainSide || !isRearranged(card, sheet);
  const geometry = plateGeometry(size, sheet.rows, sheet.cols, indicators);
  const style = {
    gridTemplateColumns: `${geometry.headerWidth}px repeat(${sheet.cols}, ${size.width}px)`,
    gridTemplateRows: `${geometry.headerHeight}px repeat(${sheet.rows}, ${size.height}px)`,
    paddingLeft: geometry.leftPad,
    paddingTop: geometry.topPad,
    paddingRight: geometry.edgePad,
    paddingBottom: geometry.edgePad,
  } as CSSProperties;

  return (
    <WellTooltipSourceContext.Provider value={tooltipSource}>
      <div className="flex justify-center">
        <div
          ref={wellsRef}
          role="grid"
          aria-label="Plate wells"
          data-focus="wells"
          aria-multiselectable
          className="relative grid select-none gap-1 outline-none"
          style={style}
          tabIndex={0}
          onAnimationStart={syncSelectionGlow}
          onKeyDown={onKeyDown}
          onContextMenu={onContextMenu}
          onPointerDown={event => pressWellsGrid(event, selection.clear)}
        >
          <button
            type="button"
            aria-label="Select every well"
            className={HEADER}
            style={{ gridRow: 1, gridColumn: 1 }}
            onClick={selection.selectAll}
          />
          {Array.from({ length: sheet.cols }, (_, col) => (
            <button
              key={`col-${col}`}
              type="button"
              aria-label={`Select column ${col + 1}`}
              className={HEADER}
              style={{ gridRow: 1, gridColumn: col + 2 }}
              onClick={event => selection.selectColumn(col, pressModifiers(event))}
            >
              {col + 1}
            </button>
          ))}
          {Array.from({ length: sheet.rows }, (_, row) => (
            <button
              key={`row-${row}`}
              type="button"
              aria-label={`Select row ${rowLetter(row)}`}
              className={HEADER}
              style={{ gridRow: row + 2, gridColumn: 1 }}
              onClick={event => selection.selectRow(row, pressModifiers(event))}
            >
              {rowLetter(row)}
            </button>
          ))}
          {wells.map(view => (
            <WorkbenchPlateWellButton
              key={view.key}
              view={view}
              density={size.density}
              selected={marksOf(view, selection.shownKeys)}
              cut={marksOf(view, cutKeys)}
              copied={marksOf(view, copiedKeys)}
              actions={actions}
            />
          ))}
          {indicators.length > 0 && showsAssayIndicators && (
            <IndicatorOverlay indicators={indicators} geometry={geometry} isDimmed={isStainSide} />
          )}
        </div>
      </div>
    </WellTooltipSourceContext.Provider>
  );
}

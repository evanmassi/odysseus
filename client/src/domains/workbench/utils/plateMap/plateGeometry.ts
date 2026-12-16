import type { WellSize } from './labwareSizing';
import type { IndicatorCluster, IndicatorPlacement, PlateIndicator } from './plateLayers';

export interface PlateGeometry {
  leftPad: number;
  topPad: number;
  edgePad: number;
  headerWidth: number;
  headerHeight: number;
  cellWidth: number;
  cellHeight: number;
  rows: number;
  cols: number;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Span {
  indicator: PlateIndicator;
  cluster: IndicatorCluster;
  from: number;
  to: number;
}

interface Bracket extends Span {
  lane: number;
}

interface BracketShape {
  path: string;
  x: number;
  y: number;
  text: string;
  color: string;
  shade: number;
}

interface IndicatorShapes {
  areas: Array<{ fill: string; edge: string; color: string; shade: number }>;
  rings: Array<Box & { color: string; shade: number }>;
  tags: Array<{ x: number; y: number; width: number; text: string; color: string }>;
  wellTags: Array<{ x: number; y: number; text: string; color: string }>;
  topBrackets: BracketShape[];
  leftBrackets: BracketShape[];
}

const GAP = 4;
const HALF_GAP = GAP / 2;
const LANE = 16;
const OUTLINE_ROOM = HALF_GAP + 2;
const HEADER_WIDTH = 16;
const HEADER_HEIGHT = 14;
const TAG_CHARACTER_WIDTH = 6.2;
const TAG_PADDING = 12;

const LABEL_CHARACTER_WIDTH = 6;
const WELL_TAG_CHARACTER_WIDTH = 5.4;
const WELL_TAG_INSET = 3;
const MOST_LANES_PER_SIDE = 3;
const LABEL_SPACING = 4;
const SIDE_LABEL_ROOM = 14;
const SIDE_LINE_INSET = 6;
const SIDE_TEXT_DROP = 4;
const WIDEST_SIDE_LABEL = 150;

const labelWidth = (text: string) => text.length * LABEL_CHARACTER_WIDTH;

function fitLabel(text: string, room: number, characterWidth = LABEL_CHARACTER_WIDTH): string {
  const fits = Math.max(1, Math.floor(room / characterWidth));
  return text.length <= fits ? text : `${text.slice(0, Math.max(1, fits - 1)).trimEnd()}…`;
}

type Overlap = (a: Span, b: Span) => boolean;

const sharesRows: Overlap = (a, b) => a.from <= b.to && b.from <= a.to;
const touches: Overlap = (a, b) => a.from < b.to + LABEL_SPACING && b.from < a.to + LABEL_SPACING;

function assignLanes(
  spans: Span[],
  overlaps: Overlap
): { lanes: number; brackets: Bracket[]; overflow: Span[] } {
  const lanes: Span[][] = [];
  const brackets: Bracket[] = [];
  const overflow: Span[] = [];
  const biggestFirst = [...spans].sort(
    (a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from
  );
  for (const span of biggestFirst) {
    const free = lanes.findIndex(lane => !lane.some(taken => overlaps(taken, span)));
    const lane = free >= 0 ? free : lanes.length < MOST_LANES_PER_SIDE ? lanes.length : -1;
    if (lane < 0) {
      overflow.push(span);
      continue;
    }
    lanes[lane] = [...(lanes[lane] ?? []), span];
    brackets.push({ ...span, lane });
  }
  return { lanes: lanes.length, brackets, overflow };
}

function topSpan(indicator: PlateIndicator, cluster: IndicatorCluster, cellWidth: number): Span {
  const pitch = cellWidth + GAP;
  const left = cluster.left * pitch + HALF_GAP;
  const right = cluster.right * pitch + cellWidth - HALF_GAP;
  const middle = (left + right) / 2;
  const halfLabel = Math.min(labelWidth(indicator.text), right - left + 2 * pitch) / 2;
  return {
    indicator,
    cluster,
    from: Math.min(left, middle - halfLabel),
    to: Math.max(right, middle + halfLabel),
  };
}

function bracketsOf(indicators: readonly PlateIndicator[], cellWidth = 0) {
  const clustersAt = (place: 'bracketTop' | 'bracketLeft') =>
    indicators
      .filter(indicator => indicator.showsBracket)
      .flatMap(indicator =>
        indicator.clusters
          .filter(cluster => cluster.place === place)
          .map(cluster => ({ indicator, cluster }))
      );
  const top = assignLanes(
    clustersAt('bracketTop').map(({ indicator, cluster }) =>
      topSpan(indicator, cluster, cellWidth)
    ),
    touches
  );
  const left = assignLanes(
    clustersAt('bracketLeft').map(({ indicator, cluster }) => ({
      indicator,
      cluster,
      from: cluster.top,
      to: cluster.bottom,
    })),
    sharesRows
  );
  const crowdedOut = new Set([...top.overflow, ...left.overflow].map(span => span.cluster));
  return { top, left, crowdedOut };
}

const lanePad = (lanes: number) => (lanes ? lanes * LANE + HALF_GAP : 0);

interface Lanes {
  lanes: number;
  brackets: Bracket[];
}

const sideLaneWidths = ({ lanes, brackets }: Lanes): number[] =>
  Array.from(
    { length: lanes },
    (_, lane) =>
      Math.max(
        ...brackets
          .filter(bracket => bracket.lane === lane)
          .map(bracket => Math.min(labelWidth(bracket.indicator.text), WIDEST_SIDE_LABEL))
      ) + SIDE_LABEL_ROOM
  );

const sum = (numbers: readonly number[]) => numbers.reduce((total, each) => total + each, 0);

const sidePad = (left: Lanes) => (left.lanes ? sum(sideLaneWidths(left)) + HALF_GAP : 0);

export function indicatorWidthPad(indicators: readonly PlateIndicator[]): number {
  return sidePad(bracketsOf(indicators).left) + (indicators.length ? OUTLINE_ROOM : 0);
}

export function plateGeometry(
  size: WellSize,
  rows: number,
  cols: number,
  indicators: readonly PlateIndicator[]
): PlateGeometry {
  const { top, left } = bracketsOf(indicators, size.width);
  return {
    leftPad: sidePad(left),
    topPad: lanePad(top.lanes),
    edgePad: indicators.length ? OUTLINE_ROOM : 0,
    headerWidth: HEADER_WIDTH,
    headerHeight: HEADER_HEIGHT,
    cellWidth: size.width,
    cellHeight: size.height,
    rows,
    cols,
  };
}

export const plateWidth = (geometry: PlateGeometry) =>
  geometry.leftPad +
  geometry.headerWidth +
  geometry.cols * (geometry.cellWidth + GAP) +
  geometry.edgePad;

export const plateHeight = (geometry: PlateGeometry) =>
  geometry.topPad +
  geometry.headerHeight +
  geometry.rows * (geometry.cellHeight + GAP) +
  geometry.edgePad;

const cellLeft = (geometry: PlateGeometry, col: number) =>
  geometry.leftPad + geometry.headerWidth + GAP + col * (geometry.cellWidth + GAP);

const cellTop = (geometry: PlateGeometry, row: number) =>
  geometry.topPad + geometry.headerHeight + GAP + row * (geometry.cellHeight + GAP);

function clusterOutline(cluster: IndicatorCluster, geometry: PlateGeometry) {
  const inside = new Set(cluster.cells.map(({ row, col }) => `${row},${col}`));
  let fill = '';
  let edge = '';
  for (const { row, col } of cluster.cells) {
    const box = cellBox(geometry, row, col);
    fill += `M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}Z`;
    if (!inside.has(`${row - 1},${col}`)) edge += `M${box.x} ${box.y}h${box.width}`;
    if (!inside.has(`${row + 1},${col}`)) edge += `M${box.x} ${box.y + box.height}h${box.width}`;
    if (!inside.has(`${row},${col - 1}`)) edge += `M${box.x} ${box.y}v${box.height}`;
    if (!inside.has(`${row},${col + 1}`)) edge += `M${box.x + box.width} ${box.y}v${box.height}`;
  }
  return { fill, edge };
}

const cellBox = (geometry: PlateGeometry, row: number, col: number): Box => ({
  x: cellLeft(geometry, col) - HALF_GAP,
  y: cellTop(geometry, row) - HALF_GAP,
  width: geometry.cellWidth + GAP,
  height: geometry.cellHeight + GAP,
});

export function indicatorShapes(
  indicators: readonly PlateIndicator[],
  geometry: PlateGeometry
): IndicatorShapes {
  const shapes: IndicatorShapes = {
    areas: [],
    rings: [],
    tags: [],
    wellTags: [],
    topBrackets: [],
    leftBrackets: [],
  };
  const { top, left, crowdedOut } = bracketsOf(indicators, geometry.cellWidth);
  for (const indicator of indicators) {
    for (const cluster of indicator.clusters) {
      const isBorderForText = cluster.place === 'wellBorder' && indicator.kind === 'fill';
      const place: IndicatorPlacement =
        crowdedOut.has(cluster) || isBorderForText ? 'corner' : cluster.place;
      if (place === 'inWell') {
        for (const { row, col } of cluster.cells) {
          shapes.wellTags.push({
            x: cellLeft(geometry, col) + WELL_TAG_INSET,
            y: cellTop(geometry, row) + geometry.cellHeight - WELL_TAG_INSET,
            text: fitLabel(
              indicator.label || indicator.text,
              geometry.cellWidth - WELL_TAG_INSET * 2,
              WELL_TAG_CHARACTER_WIDTH
            ),
            color: indicator.color,
          });
        }
        continue;
      }
      if (place === 'wellBorder') {
        if (indicator.kind === 'stripe') continue;
        for (const { row, col } of cluster.cells) {
          shapes.rings.push({
            x: cellLeft(geometry, col) + 1,
            y: cellTop(geometry, row) + 1,
            width: geometry.cellWidth - 2,
            height: geometry.cellHeight - 2,
            color: indicator.color,
            shade: indicator.shade,
          });
        }
        continue;
      }
      if (indicator.showsOutline)
        shapes.areas.push({
          ...clusterOutline(cluster, geometry),
          color: indicator.color,
          shade: indicator.shade,
        });
      if (place === 'corner') {
        const firstCol = Math.min(
          ...cluster.cells.filter(cell => cell.row === cluster.top).map(cell => cell.col)
        );
        const box = cellBox(geometry, cluster.top, firstCol);
        shapes.tags.push({
          x: box.x,
          y: box.y,
          width: indicator.text.length * TAG_CHARACTER_WIDTH + TAG_PADDING,
          text: indicator.text,
          color: indicator.color,
        });
      }
    }
  }

  for (const { indicator, cluster, from, to, lane } of top.brackets) {
    const y = (top.lanes - lane - 1) * LANE + 12;
    const x1 = cellLeft(geometry, cluster.left) + HALF_GAP;
    const x2 = cellLeft(geometry, cluster.right) + geometry.cellWidth - HALF_GAP;
    shapes.topBrackets.push({
      path: `M${x1} ${y + 4}v-4H${x2}v4`,
      x: (x1 + x2) / 2,
      y: y - 2,
      text: fitLabel(indicator.text, to - from),
      color: indicator.color,
      shade: indicator.shade,
    });
  }
  const laneWidths = sideLaneWidths(left);
  for (const { indicator, from, to, lane } of left.brackets) {
    const x = geometry.leftPad - HALF_GAP - sum(laneWidths.slice(0, lane)) - SIDE_LINE_INSET;
    const y1 = cellTop(geometry, from) + HALF_GAP;
    const y2 = cellTop(geometry, to) + geometry.cellHeight - HALF_GAP;
    shapes.leftBrackets.push({
      path: `M${x + 4} ${y1}h-4V${y2}h4`,
      x: x - 4,
      y: (y1 + y2) / 2 + SIDE_TEXT_DROP,
      text: fitLabel(indicator.text, WIDEST_SIDE_LABEL),
      color: indicator.color,
      shade: indicator.shade,
    });
  }
  return shapes;
}

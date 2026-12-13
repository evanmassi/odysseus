import type {
  FlowDiagramBox,
  FlowDiagramModel,
  FlowDiagramStep,
  FlowDiagramSubStep,
  FlowDiagramWait,
} from './flowDiagramModel';

export const FLOW_DIAGRAM_METRICS = {
  boxWidth: 236,
  minBoxWidth: 180,
  maxBoxWidth: 340,
  boxHeight: 70,
  actionRow: 60,
  subStepLine: 20,
  boxChrome: 14,
  columnGap: 30,
  waitGap: 230,
  stackGap: 26,
  stackWaitSpace: 44,
  rightWaitLabel: 32,
  downWaitLabel: 42,
  lead: 26,
  framePad: 10,
  header: 30,
  duringGap: 22,
  duringSpacing: 10,
  rowGap: 30,
  rowWaitSpace: 20,
  arrowY: 32,
  turnOut: 14,
} as const;

export interface PlacedStep {
  step: FlowDiagramStep;
  x: number;
  y: number;
  width: number;
  height: number;
  duringOf: string | undefined;
}

export interface FlowDiagramFrame {
  sectionIndex: number;
  isContinued: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlowDiagramArrow {
  path: string;
  waits: FlowDiagramWait[];
  labelId: string;
  labelX: number;
  labelY: number;
  labelWidth: number;
  labelAnchor: 'middle' | 'start';
  direction: 'right' | 'down';
  isStraight: boolean;
}

export interface FlowDiagramLink {
  x: number;
  y1: number;
  y2: number;
}

export interface FlowDiagramLayout {
  height: number;
  frames: FlowDiagramFrame[];
  steps: PlacedStep[];
  arrows: FlowDiagramArrow[];
  links: FlowDiagramLink[];
}

interface Row {
  sectionIndex: number;
  items: FlowDiagramBox[];
}

const M = FLOW_DIAGRAM_METRICS;

const lineCount = (subSteps: readonly FlowDiagramSubStep[]): number =>
  subSteps.reduce((count, sub) => count + 1 + lineCount(sub.subSteps), 0);

const estimatedHeight = (step: FlowDiagramStep) =>
  M.boxHeight + (step.actions.length - 1) * M.actionRow + lineCount(step.subSteps) * M.subStepLine;
const gapAfter = (box: FlowDiagramBox) => (box.waitsAfter.length ? M.waitGap : M.columnGap);
const waitLabelId = (box: FlowDiagramBox) => `waits-after-${box.step.id}`;

function rowsOf(
  boxes: readonly FlowDiagramBox[],
  width: number,
  boxWidth: number,
  isStacked: boolean
): Row[] {
  const rows: Row[] = [];
  let x = 0;
  boxes.forEach(box => {
    const row = rows[rows.length - 1];
    const last = row?.items[row.items.length - 1];
    if (row && last && row.sectionIndex === box.sectionIndex) {
      const nextX = x + boxWidth + gapAfter(last);
      if (isStacked || nextX + boxWidth <= width) {
        row.items.push(box);
        x = nextX;
        return;
      }
    }
    rows.push({ sectionIndex: box.sectionIndex, items: [box] });
    x = M.lead;
  });
  return rows;
}

function sharedBoxWidth(rows: readonly Row[], width: number, isStacked: boolean): number {
  const room = width - M.lead - M.framePad;
  const roomPerBox = (row: Row) =>
    (room - row.items.slice(0, -1).reduce((sum, box) => sum + gapAfter(box), 0)) / row.items.length;
  const widest = isStacked ? room : Math.min(...rows.map(roomPerBox));
  return Math.floor(Math.min(M.maxBoxWidth, widest));
}

export function flowDiagramLayout(
  model: FlowDiagramModel,
  width: number,
  contentHeights: ReadonlyMap<string, number>
): FlowDiagramLayout {
  const heightOf = (step: FlowDiagramStep) => {
    const measured = contentHeights.get(step.id);
    return measured === undefined ? estimatedHeight(step) : measured + M.boxChrome;
  };
  const waitLabelHeight = (box: FlowDiagramBox, oneLine: number) =>
    box.waitsAfter.length ? (contentHeights.get(waitLabelId(box)) ?? oneLine) : 0;
  const gapBelow = (box: FlowDiagramBox, plainGap: number, waitSpace: number) =>
    box.waitsAfter.length ? waitLabelHeight(box, M.downWaitLabel) + waitSpace : plainGap;
  const baseWidth = Math.max(M.minBoxWidth, Math.min(M.boxWidth, width - M.lead - M.framePad));
  const isStacked = M.lead + 2 * baseWidth + M.columnGap > width;
  const rows = rowsOf(model.boxes, width, baseWidth, isStacked);
  const boxWidth = Math.max(baseWidth, sharedBoxWidth(rows, width, isStacked));
  const frames: FlowDiagramFrame[] = [];
  const steps: PlacedStep[] = [];
  const arrows: FlowDiagramArrow[] = [];
  const links: FlowDiagramLink[] = [];
  const seenSections = new Set<number>();
  const headerOf = (row: Row) => (model.sections[row.sectionIndex].numeral ? M.header : 0);

  const placeBox = (
    box: FlowDiagramBox,
    x: number,
    y: number,
    height = heightOf(box.step)
  ): number => {
    steps.push({ step: box.step, x, y, width: boxWidth, height, duringOf: undefined });
    if (!box.step.during.length) return y + height;
    let duringY = y + height + M.duringGap;
    links.push({ x: x + 28, y1: y + height, y2: duringY });
    for (const during of box.step.during) {
      const duringHeight = heightOf(during);
      steps.push({
        step: during,
        x,
        y: duringY,
        width: boxWidth,
        height: duringHeight,
        duringOf: box.step.number,
      });
      duringY += duringHeight + M.duringSpacing;
    }
    return duringY - M.duringSpacing;
  };

  let y = 0;
  rows.forEach((row, rowIndex) => {
    const top = y + headerOf(row) + M.framePad;
    let bottom = top;
    const lastItem = row.items[row.items.length - 1];
    let exit = { path: '', labelX: 0, labelWidth: 0 };

    if (isStacked) {
      let cursor = top;
      row.items.forEach(box => {
        const boxBottom = placeBox(box, M.lead, cursor);
        const centerX = M.lead + boxWidth / 2;
        bottom = boxBottom;
        const frameLeft = M.lead - M.framePad;
        exit = {
          path: `M${centerX} ${boxBottom + 3}`,
          labelX: frameLeft,
          labelWidth: width - frameLeft,
        };
        if (box === lastItem) return;
        const gap = gapBelow(box, M.stackGap, M.stackWaitSpace);
        arrows.push({
          path: `M${centerX} ${boxBottom + 3} V${boxBottom + gap - 5}`,
          waits: box.waitsAfter,
          labelId: waitLabelId(box),
          labelX: centerX,
          labelY: boxBottom + gap / 2,
          labelWidth: boxWidth + 2 * M.framePad,
          labelAnchor: 'middle',
          direction: 'down',
          isStraight: true,
        });
        cursor = boxBottom + gap;
      });
    } else {
      const arrowY = top + M.arrowY;
      const rowHeight = Math.max(
        ...row.items.map(box => heightOf(box.step)),
        ...row.items.slice(0, -1).map(box => waitLabelHeight(box, M.rightWaitLabel))
      );
      let x = M.lead;
      row.items.forEach((box, itemIndex) => {
        const previous = row.items[itemIndex - 1];
        if (previous) {
          const x1 = x - gapAfter(previous) + 3;
          const x2 = x - 5;
          arrows.push({
            path: `M${x1} ${arrowY} H${x2}`,
            waits: previous.waitsAfter,
            labelId: waitLabelId(previous),
            labelX: (x1 + x2) / 2,
            labelY: previous.waitsAfter.length ? top + rowHeight / 2 : arrowY,
            labelWidth: x2 - x1,
            labelAnchor: 'middle',
            direction: 'right',
            isStraight: true,
          });
        }
        bottom = Math.max(bottom, placeBox(box, x, top, rowHeight));
        x += boxWidth + gapAfter(box);
      });
      const lastRight = x - gapAfter(lastItem);
      const turnX = Math.min(width + 6, lastRight + M.turnOut);
      const labelX = (turnX + 6) / 2;
      exit = {
        path: `M${lastRight + 3} ${arrowY} H${turnX}`,
        labelX,
        labelWidth: 2 * (lastRight - labelX),
      };
    }

    frames.push({
      sectionIndex: row.sectionIndex,
      isContinued: seenSections.has(row.sectionIndex),
      x: M.lead - M.framePad,
      y,
      width: width - M.lead + M.framePad,
      height: bottom + M.framePad - y,
    });
    seenSections.add(row.sectionIndex);

    const next = rows[rowIndex + 1];
    const gap = gapBelow(lastItem, M.rowGap, M.rowWaitSpace);
    if (next) {
      const midY = bottom + M.framePad + gap / 2;
      const nextArrowY = bottom + M.framePad + gap + headerOf(next) + M.framePad + M.arrowY;
      arrows.push({
        path: `${exit.path} V${midY} H6 V${nextArrowY} H${M.lead - M.framePad - 4}`,
        waits: lastItem.waitsAfter,
        labelId: waitLabelId(lastItem),
        labelX: exit.labelX,
        labelY: midY,
        labelWidth: exit.labelWidth,
        labelAnchor: isStacked ? 'start' : 'middle',
        direction: 'down',
        isStraight: false,
      });
    }
    y = bottom + M.framePad + gap;
  });

  return {
    height: Math.max(0, y - M.rowGap),
    frames,
    steps,
    arrows,
    links,
  };
}

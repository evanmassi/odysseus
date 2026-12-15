import { memo, useId, type CSSProperties } from 'react';

import { Tooltip } from '@shared/ui';

import {
  bodySpanOf,
  type PartRole,
  type ShapePart,
} from '../../../../utils/plateMap/labwareShapes';
import { SHAPE_METRICS, type LabwareShape } from '../../../../utils/plateMap/labwareSizing';
import { tinted } from '../../../../utils/plateMap/wellContents';

import { WorkbenchLabwareShape } from './WorkbenchLabwareShape';
import { WorkbenchWellTooltip } from './WorkbenchWellTooltip';

import type { WellPointerActions } from './useWellPointerActions';
import type { WellColor, WellLine } from '../../../../utils/plateMap/wellContents';

const PART_CLASSES: Readonly<Record<PartRole, string>> = {
  cap: 'fill-foreground/15 stroke-foreground/40 [stroke-width:1.2]',
  body: 'fill-transparent stroke-foreground/40 [stroke-width:1.4] group-hover:stroke-foreground/60',
  rim: 'fill-none stroke-foreground/20 [stroke-dasharray:3_3] [stroke-width:1]',
};

export interface OtherLabwareView {
  key: string;
  shape: LabwareShape;
  width: number;
  sizeLabel: string;
  tooltipHeading: string;
  lines: WellLine[];
  colors: Array<WellColor | undefined>;
  stainLook: 'stained' | 'unassigned' | undefined;
  wellBorderColor: string | undefined;
  poolSize: number | undefined;
  isCut: boolean;
  isCopied: boolean;
}

interface WorkbenchOtherLabwareButtonProps {
  view: OtherLabwareView;
  isSelected: boolean;
  actions: WellPointerActions;
}

const WELL_BORDER_STROKE = 3;
const UNASSIGNED_DASH = '4 3';

function bodyTint(view: OtherLabwareView, isSelected: boolean, splitFill: string): CSSProperties {
  const { colors, wellBorderColor, stainLook } = view;
  const [only, ...others] = colors;
  return {
    ...(only && !others.length && { fill: tinted(only.color, only.tint), stroke: only.color }),
    ...(others.length > 0 && { fill: splitFill }),
    ...(wellBorderColor && { stroke: wellBorderColor, strokeWidth: WELL_BORDER_STROKE }),
    ...(stainLook === 'unassigned' && { strokeDasharray: UNASSIGNED_DASH }),
    ...(isSelected && { stroke: 'hsl(var(--primary))', strokeWidth: 2.4 }),
  };
}

interface WellSplitProps {
  id: string;
  colors: ReadonlyArray<WellColor | undefined>;
  span: readonly [left: number, right: number];
}

function WellSplit({ id, colors, span: [left, right] }: WellSplitProps) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={left} x2={right} y1={0} y2={0}>
      {colors.flatMap((part, slot) => {
        const stopColor = part ? tinted(part.color, part.tint) : 'transparent';
        return [slot, slot + 1].map(edge => (
          <stop key={`${slot}-${edge}`} offset={edge / colors.length} style={{ stopColor }} />
        ));
      })}
    </linearGradient>
  );
}

export const WorkbenchOtherLabwareButton = memo(function WorkbenchOtherLabwareButton({
  view,
  isSelected,
  actions,
}: WorkbenchOtherLabwareButtonProps) {
  const {
    key: wellKey,
    shape,
    width,
    sizeLabel,
    tooltipHeading,
    lines,
    stainLook,
    poolSize,
    isCut,
    isCopied,
  } = view;
  const splitId = useId();
  const metrics = SHAPE_METRICS[shape];
  const [left, top, boxWidth, boxHeight] = metrics.textBox;
  return (
    <Tooltip
      isClickThrough
      content={<WorkbenchWellTooltip wellKey={wellKey} heading={tooltipHeading} />}
    >
      <div
        role="gridcell"
        data-well-key={wellKey}
        tabIndex={-1}
        aria-selected={isSelected}
        onPointerDown={event => actions.onPointerDown(wellKey, event)}
        onPointerEnter={() => actions.onPointerEnter(wellKey)}
        onDoubleClick={() => actions.onDoubleClick(wellKey)}
        onContextMenu={event => actions.onContextMenu(wellKey, event)}
        className={`group relative flex cursor-pointer flex-col items-center gap-1 ${metrics.isVertical ? 'min-w-16' : ''}`}
      >
        <div className={`relative ${isCut ? 'clipboard-cut' : ''}`}>
          {isCopied && <span aria-hidden className="clipboard-ants" />}
          <WorkbenchLabwareShape
            shape={shape}
            className="block h-auto overflow-visible"
            style={{ width }}
            defs={
              view.colors.length > 1 ? (
                <WellSplit id={splitId} colors={view.colors} span={bodySpanOf(shape)} />
              ) : undefined
            }
            lookOf={(part: ShapePart) => ({
              className: PART_CLASSES[part.role],
              style:
                part.role === 'body' ? bodyTint(view, isSelected, `url(#${splitId})`) : undefined,
            })}
          />
          <div
            className={`absolute flex flex-col items-center justify-center gap-[3px] overflow-hidden text-center ${stainLook ? 'text-muted-foreground' : 'text-foreground'} ${
              metrics.isVertical
                ? 'rotate-180 text-label-2xs leading-[13px] [writing-mode:vertical-rl]'
                : 'text-label-2xs leading-[14px]'
            }`}
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: `${boxWidth}%`,
              height: `${boxHeight}%`,
            }}
          >
            {lines.map((line, index) => (
              <span
                key={index}
                className={
                  metrics.isVertical
                    ? 'block truncate'
                    : 'flex flex-wrap justify-center gap-x-1.5 gap-y-px'
                }
              >
                {line.label && <span>{line.label}</span>}
                {line.readable && (
                  <span
                    className={metrics.isVertical ? 'ms-[.55em] font-semibold' : 'font-semibold'}
                  >
                    {line.readable}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
        <span className="font-mono text-label-2xs tracking-wide text-muted-foreground/80">
          {sizeLabel}
          {poolSize !== undefined && (
            <b className="ms-1 font-semibold text-foreground">×{poolSize}</b>
          )}
        </span>
      </div>
    </Tooltip>
  );
});

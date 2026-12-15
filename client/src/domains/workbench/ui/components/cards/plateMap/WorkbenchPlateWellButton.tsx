import { memo, type CSSProperties } from 'react';

import { Tooltip } from '@shared/ui';

import { tinted, WELL_EDGE_TINT } from '../../../../utils/plateMap/wellContents';

import { wellKeyUnder } from './wellKeyUnder';
import { WorkbenchWellTooltip } from './WorkbenchWellTooltip';

import type { WellPointerActions } from './useWellPointerActions';
import type { WellDensity } from '../../../../utils/plateMap/labwareSizing';
import type { ReplicateGroup } from '../../../../utils/plateMap/replicatesShownAsOne';
import type { WellColor, WellLine } from '../../../../utils/plateMap/wellContents';

export interface PlateWellView {
  key: string;
  row: number;
  col: number;
  replicateGroup: ReplicateGroup | undefined;
  tooltipHeading: string;
  shownLine: WellLine | undefined;
  isFilled: boolean;
  colors: Array<WellColor | undefined>;
  stripes: Array<WellColor | undefined>;
  stainLook: 'stained' | 'unassigned' | undefined;
  wellBorderColor: string | undefined;
  poolSize: number | undefined;
}

export type WellMarks = string | undefined;

interface WorkbenchPlateWellButtonProps {
  view: PlateWellView;
  density: WellDensity;
  selected: WellMarks;
  cut: WellMarks;
  copied: WellMarks;
  actions: WellPointerActions;
}

export const PART_SEPARATOR = '|';
export const WHOLE_WELL = '*';

const WELL_BORDER_WIDTH = 3;

const PRESSABLE_UP_TO_NEXT_WELL = 'before:absolute before:-inset-[5px]';

const DENSITY_CLASSES: Readonly<Record<WellDensity, string>> = {
  tiny: '',
  narrow: 'px-[3px] text-label-2xs leading-[13px]',
  roomy: 'px-2.5 text-label-2xs leading-[14px]',
};

const colorStyle = ([only, ...others]: ReadonlyArray<WellColor | undefined>): CSSProperties =>
  only && !others.length
    ? {
        backgroundColor: tinted(only.color, only.tint),
        borderColor: tinted(only.color, WELL_EDGE_TINT),
      }
    : {};

export const WorkbenchPlateWellButton = memo(function WorkbenchPlateWellButton({
  view,
  density,
  selected,
  cut,
  copied,
  actions,
}: WorkbenchPlateWellButtonProps) {
  const {
    key: wellKey,
    row,
    col,
    replicateGroup,
    tooltipHeading,
    shownLine,
    isFilled,
    colors,
    stripes,
    stainLook,
    wellBorderColor,
    poolSize,
  } = view;
  const isPart = (marks: WellMarks, key: string) =>
    marks !== WHOLE_WELL && !!marks?.split(PART_SEPARATOR).includes(key);
  const isNarrow = density === 'narrow';
  return (
    <Tooltip
      isClickThrough
      content={<WorkbenchWellTooltip wellKey={wellKey} heading={tooltipHeading} />}
    >
      <div
        role="gridcell"
        data-well-key={wellKey}
        tabIndex={-1}
        aria-selected={selected === WHOLE_WELL}
        onPointerDown={event => actions.onPointerDown(wellKeyUnder(event), event)}
        onPointerOver={event => actions.onPointerEnter(wellKeyUnder(event))}
        onDoubleClick={event => actions.onDoubleClick(wellKeyUnder(event))}
        onContextMenu={event => actions.onContextMenu(wellKeyUnder(event), event)}
        className={`${PRESSABLE_UP_TO_NEXT_WELL} relative flex cursor-pointer items-center justify-center border py-0.5 ${
          stainLook ? 'text-muted-foreground' : 'text-foreground'
        } ${isFilled ? 'border-foreground/45' : 'border-foreground/15'} ${
          stainLook === 'unassigned' ? 'border-dashed' : ''
        } ${selected === WHOLE_WELL ? 'z-10 selection-glow' : ''} ${
          cut === WHOLE_WELL ? 'clipboard-cut' : ''
        } ${DENSITY_CLASSES[density]}`}
        style={{
          gridRow: `${row + 2} / span ${replicateGroup?.height ?? 1}`,
          gridColumn: `${col + 2} / span ${replicateGroup?.width ?? 1}`,
          ...colorStyle(colors),
          ...(wellBorderColor && { borderColor: wellBorderColor, borderWidth: WELL_BORDER_WIDTH }),
        }}
      >
        {colors.length > 1 && (
          <span aria-hidden className="pointer-events-none absolute inset-0 flex">
            {colors.map((part, slot) => (
              <i
                key={slot}
                className="flex-1"
                style={{ backgroundColor: part && tinted(part.color, part.tint) }}
              />
            ))}
          </span>
        )}
        {stripes.length > 0 && (
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex flex-col">
            {stripes.map((stripe, slot) => (
              <i
                key={slot}
                className="h-1"
                style={{
                  backgroundColor:
                    stripe && `color-mix(in srgb, ${stripe.color} ${stripe.tint}%, transparent)`,
                }}
              />
            ))}
          </span>
        )}
        {replicateGroup && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-[3px] z-[5] grid gap-1"
            style={{
              gridTemplate: `repeat(${replicateGroup.height}, 1fr) / repeat(${replicateGroup.width}, 1fr)`,
            }}
          >
            {replicateGroup.keys.map(key => (
              <i
                key={key}
                data-well-key={key}
                className={`pointer-events-auto relative border border-dashed border-foreground/20 ${
                  isPart(selected, key) ? 'z-10 selection-glow' : ''
                } ${isPart(cut, key) ? 'bg-background/50' : ''}`}
              >
                {isPart(copied, key) && <span className="clipboard-ants" />}
              </i>
            ))}
          </span>
        )}
        {copied === WHOLE_WELL && <span aria-hidden className="clipboard-ants" />}
        {poolSize !== undefined && (
          <span className="pointer-events-none absolute bottom-0 right-0.5 z-[6] font-mono text-label-2xs font-semibold leading-none text-foreground [text-shadow:0_0_3px_hsl(var(--background))]">
            ×{poolSize}
          </span>
        )}
        {shownLine && density !== 'tiny' && (
          <span
            className={`pointer-events-none relative flex max-h-full w-full items-center overflow-hidden text-center ${
              isNarrow ? 'flex-col-reverse' : 'flex-col'
            }`}
          >
            {shownLine.label && (
              <span className={`max-w-full truncate ${isNarrow ? 'text-muted-foreground' : ''}`}>
                {shownLine.label}
              </span>
            )}
            {shownLine.readable && (
              <span
                className={`max-w-full font-semibold ${isNarrow ? 'leading-[12px]' : 'truncate'}`}
              >
                {shownLine.readable}
              </span>
            )}
          </span>
        )}
      </div>
    </Tooltip>
  );
});

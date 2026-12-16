import type { CSSProperties } from 'react';

import type { IndicatorKind } from '../../../utils/plateMap/plateLayers';

export const SWATCH_HOVER =
  'hover:outline hover:outline-2 hover:outline-offset-1 hover:outline-foreground/50';

export const indicatorSwatchEdge = (kind: IndicatorKind) =>
  kind === 'fill' ? '' : 'border-[1.5px]';

export const indicatorSwatchClass = (kind: IndicatorKind) =>
  `box-border inline-block h-3.5 w-3.5 flex-none ${indicatorSwatchEdge(kind)}`;

export const indicatorSwatchStyle = (kind: IndicatorKind, color = 'currentColor'): CSSProperties =>
  kind === 'fill'
    ? { backgroundColor: color }
    : {
        borderColor: color,
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
        boxShadow: kind === 'stripe' ? `inset 0 4px 0 ${color}` : undefined,
      };

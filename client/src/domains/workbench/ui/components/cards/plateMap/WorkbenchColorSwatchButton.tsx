import type { MouseEvent } from 'react';

import { indicatorSwatchClass, indicatorSwatchStyle } from '../../board/indicatorSwatch';

import type { IndicatorKind } from '../../../../utils/plateMap/plateLayers';

interface WorkbenchColorSwatchButtonProps {
  label: string;
  kind: IndicatorKind;
  color: string | undefined;
  isOpen: boolean;
  isDisabled?: boolean;
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function WorkbenchColorSwatchButton({
  label,
  kind,
  color,
  isOpen,
  isDisabled = false,
  onToggle,
}: WorkbenchColorSwatchButtonProps) {
  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-label={label}
      aria-expanded={isOpen}
      className={`${indicatorSwatchClass(color ? kind : 'fill')} disabled:opacity-30 ${
        color ? '' : 'border border-foreground/30'
      }`}
      style={color ? indicatorSwatchStyle(kind, color) : undefined}
      onClick={onToggle}
    />
  );
}

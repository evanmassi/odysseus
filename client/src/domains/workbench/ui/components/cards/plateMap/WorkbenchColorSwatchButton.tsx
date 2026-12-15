import type { MouseEvent } from 'react';

interface WorkbenchColorSwatchButtonProps {
  label: string;
  color: string | undefined;
  isOpen: boolean;
  isDisabled?: boolean;
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function WorkbenchColorSwatchButton({
  label,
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
      className="h-4 w-4 flex-none border border-foreground/30 disabled:opacity-30"
      style={{ backgroundColor: color }}
      onClick={onToggle}
    />
  );
}

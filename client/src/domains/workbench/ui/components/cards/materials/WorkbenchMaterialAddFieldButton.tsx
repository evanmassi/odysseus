import { type RefObject } from 'react';

import { Plus } from 'lucide-react';

import { ADD_ICON } from '../../board/addIconClass';

interface WorkbenchMaterialAddFieldButtonProps {
  buttonRef: RefObject<HTMLButtonElement>;
  isOpen: boolean;
  onToggle: () => void;
}

export function WorkbenchMaterialAddFieldButton({
  buttonRef,
  isOpen,
  onToggle,
}: WorkbenchMaterialAddFieldButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`inline-flex items-center gap-1 type-label transition-colors hover:text-foreground ${
        isOpen ? 'text-foreground' : 'text-foreground/55'
      }`}
      aria-expanded={isOpen}
      onClick={onToggle}
    >
      <Plus aria-hidden className={ADD_ICON} />
      Add field
    </button>
  );
}

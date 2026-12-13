import { useRef, useState, type SyntheticEvent } from 'react';

import { PLATE_FORMATS, type PlateFormat } from '@odysseus/shared-schemas';
import { Check, ChevronDown } from 'lucide-react';

import { DropdownMenu, MENU_GROUP_HEADING, MenuItem } from '@shared/ui';

import { labwareLabelInGroup } from '../../../../utils/plateMap/labwareCatalog';

interface WorkbenchPlateFormatSelectorProps {
  format: PlateFormat;
  onChange: (format: PlateFormat) => void;
}

const keepInsideSelector = (event: SyntheticEvent) => event.stopPropagation();

export function WorkbenchPlateFormatSelector({
  format,
  onChange,
}: WorkbenchPlateFormatSelectorProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <span
      role="presentation"
      className="ml-1.5 mt-0.5 inline-flex"
      onDoubleClick={keepInsideSelector}
      onPointerDown={keepInsideSelector}
      onKeyDown={keepInsideSelector}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Plate size"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={`inline-flex items-center gap-0.5 border px-1 text-label-2xs [text-shadow:inherit] transition-colors ${
          isOpen
            ? 'border-primary/60 bg-primary/10 text-foreground'
            : 'border-transparent text-muted-foreground hover:border-primary/60 hover:text-foreground'
        }`}
        onClick={() => setIsOpen(open => !open)}
      >
        {labwareLabelInGroup(format)}
        <ChevronDown aria-hidden className="h-3 w-3" />
      </button>
      <DropdownMenu
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        portal
        align="start"
        aria-label="Change to"
        className="min-w-40 py-1 normal-case tracking-normal"
      >
        <span role="presentation" className={`block ${MENU_GROUP_HEADING}`}>
          Change to
        </span>
        {PLATE_FORMATS.map(candidate => (
          <MenuItem
            key={candidate}
            label={labwareLabelInGroup(candidate)}
            onClick={() => {
              setIsOpen(false);
              if (candidate !== format) onChange(candidate);
            }}
          >
            {candidate === format && <Check aria-hidden className="h-4 w-4 text-primary" />}
          </MenuItem>
        ))}
      </DropdownMenu>
    </span>
  );
}

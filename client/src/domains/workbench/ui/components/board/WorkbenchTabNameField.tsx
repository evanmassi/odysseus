import { useState } from 'react';

import { focusOnMount } from '../../../utils/dom/focusOnMount';

interface WorkbenchTabNameFieldProps {
  name: string;
  label: string;
  isActive: boolean;
  placeholder?: string;
  onRename: (name: string) => void;
  onCancel: () => void;
  onReturnFocus: () => void;
}

const LABEL_TRACKING = '0.08em';
const FIELD_CHROME_PX = 12;
const CARET_ROOM_PX = 2;

function widthFitting(text: string) {
  const chars = Math.max(1, text.length);
  return `calc(${chars} * (1ch + ${LABEL_TRACKING}) + ${FIELD_CHROME_PX + CARET_ROOM_PX}px)`;
}

export function WorkbenchTabNameField({
  name,
  label,
  isActive,
  placeholder = '',
  onRename,
  onCancel,
  onReturnFocus,
}: WorkbenchTabNameFieldProps) {
  const [typed, setTyped] = useState(name);
  return (
    <span
      data-tab-tile={isActive ? 'active' : undefined}
      className="relative z-10 flex h-[calc(1lh+1rem)] items-center px-3 type-name text-label-sm"
    >
      <input
        ref={focusOnMount}
        value={typed}
        placeholder={placeholder}
        aria-label={label}
        spellCheck={false}
        className="inline-edit-field max-w-none type-name text-label-sm text-foreground"
        style={{ width: widthFitting(typed || placeholder) }}
        onChange={event => setTyped(event.currentTarget.value)}
        onFocus={event => event.currentTarget.select()}
        onBlur={() => onRename(typed)}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== 'Escape') return;
          // PITFALL: Firefox sends the rest of this key press to the tab that takes focus.
          event.preventDefault();
          onReturnFocus();
          if (event.key === 'Enter') event.currentTarget.blur();
          else onCancel();
        }}
      />
    </span>
  );
}

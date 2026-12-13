import { useEffect, useRef, type ReactNode } from 'react';

import { useFocusLeave } from '../../../../hooks/useFocusLeave';
import { useFocusReturn } from '../../../../hooks/useFocusReturn';
import { isFinishingEdit } from '../../../../utils/dom/isFinishingEdit';
import { isTabbingOut } from '../../../../utils/dom/tabStops';

import { MATERIAL_CELL } from './materialTableStyles';
import { isSameCell, type MaterialCell, type MaterialCellEditing } from './useMaterialCellEditing';

interface WorkbenchMaterialEditableCellProps {
  cell: MaterialCell;
  editing: MaterialCellEditing;
  className?: string;
  lead?: ReactNode;
  display: ReactNode;
  editor: () => ReactNode;
  onFillDown: () => void;
}

const FOCUSABLE = 'input, [tabindex="0"]';

export function WorkbenchMaterialEditableCell({
  cell,
  editing,
  className = '',
  lead,
  display,
  editor,
  onFillDown,
}: WorkbenchMaterialEditableCellProps) {
  const isEditing = isSameCell(editing.cell, cell);
  const cellRef = useRef<HTMLTableCellElement>(null);
  const leave = useFocusLeave(() => editing.finish(cell));
  const { returnFocus, returnRef } = useFocusReturn();

  useEffect(() => {
    if (!isEditing) return;
    const control = cellRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    control?.focus();
    if (control instanceof HTMLInputElement) control.select();
  }, [isEditing]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      onFillDown();
    } else if (isFinishingEdit(event)) {
      event.preventDefault();
      returnFocus();
      editing.finish(cell);
    } else if (isTabbingOut(event) && editing.move(cell, event.shiftKey ? -1 : 1)) {
      event.preventDefault();
    }
  };

  return (
    <td
      ref={cellRef}
      data-focus-item
      data-cell={!isEditing || undefined}
      className={`${MATERIAL_CELL} ${className} ${lead ? 'relative' : ''} ${
        isEditing ? '!py-1' : 'inline-edit-host cursor-text'
      }`}
      onMouseDown={event => {
        if (isEditing || event.button !== 0) return;
        event.preventDefault();
        editing.start(cell);
      }}
      onKeyDown={isEditing ? handleKeyDown : undefined}
      onBlur={isEditing ? leave.onBlur : undefined}
      onFocus={leave.onFocus}
    >
      {lead}
      {isEditing ? (
        editor()
      ) : (
        <span
          ref={returnRef}
          data-focus-name
          role="button"
          tabIndex={0}
          className="inline-edit"
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            editing.start(cell);
          }}
        >
          {display}
        </span>
      )}
    </td>
  );
}

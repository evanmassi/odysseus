import { useEffect, useRef, type MutableRefObject } from 'react';

import { X } from 'lucide-react';

import { Tooltip } from '@shared/ui';

import { useFocusLeave } from '../../../../hooks/useFocusLeave';
import { useFocusReturn } from '../../../../hooks/useFocusReturn';
import { useTypedText } from '../../../../hooks/useTypedText';
import { focusItem } from '../../../../utils/dom/focusItem';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { isFinishingEdit } from '../../../../utils/dom/isFinishingEdit';
import { isTabbingOut } from '../../../../utils/dom/tabStops';
import { displayValue, isUnreadableAmount } from '../../../../utils/formulas/quantities';
import { withPerLabwareKind } from '../../../../utils/terms/termLookup';
import { unitChoices } from '../../../../utils/values/valueUnits';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';
import { wellTooltipContent } from '../plateMap/wellTooltipContent';

import { NEEDED_TEXT, VALUE_CELL } from './valueTableStyles';

import type { ValueLanding } from './WorkbenchValueItem';

export interface ValueCellView {
  name: string;
  value: string;
  unit: string;
  units: readonly string[] | undefined;
  hoverLines: readonly string[];
  isEditable: boolean;
  canRemove: boolean;
  isNameTaken: boolean;
  isUsed: boolean;
  isWorked: boolean;
  isNeeded: boolean;
  workedValue: string;
  isMismatched: boolean;
}

interface WorkbenchValueCellProps {
  cellId: string;
  landingRef: MutableRefObject<ValueLanding | undefined>;
  view: ValueCellView;
  isEditing: boolean;
  fillCount: number;
  onEdit: (isEditing: boolean) => void;
  onFillOthers: () => void;
  onMoveEdit: (step: 1 | -1) => boolean;
  onValueChange: (value: string) => void;
  onUnitChange: (unit: string) => void;
  onRemove: () => void;
}

export function WorkbenchValueCell({
  cellId,
  landingRef,
  view,
  isEditing,
  fillCount,
  onEdit,
  onFillOthers,
  onMoveEdit,
  onValueChange,
  onUnitChange,
  onRemove,
}: WorkbenchValueCellProps) {
  const draft = useTypedText(onValueChange);
  const finish = () => {
    draft.finish();
    onEdit(false);
  };
  const leave = useFocusLeave(finish);
  const { returnFocus, returnRef } = useFocusReturn();
  const cellRef = useRef<HTMLTableCellElement>(null);

  useEffect(() => {
    if (landingRef.current?.itemId !== cellId) return;
    landingRef.current = undefined;
    focusItem(cellRef.current);
  }, [landingRef, cellId]);

  const value = draft.typed ?? view.value;
  const isInvalid = view.isEditable && isUnreadableAmount(value, view.unit);
  const tone =
    view.isNameTaken || isInvalid
      ? ' text-danger-text'
      : view.isMismatched
        ? ' text-warning-text'
        : view.isWorked
          ? ' text-primary'
          : view.isUsed
            ? ' text-foreground'
            : ' text-foreground/60';

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (isFinishingEdit(event)) {
      event.preventDefault();
      returnFocus();
      finish();
    } else if (isTabbingOut(event)) {
      draft.finish();
      if (onMoveEdit(event.shiftKey ? -1 : 1)) event.preventDefault();
    }
  };

  return (
    <td
      ref={cellRef}
      data-focus-item
      data-cell={!isEditing || undefined}
      className={`${VALUE_CELL}${tone}`}
      onKeyDown={isEditing ? handleKeyDown : undefined}
      onBlur={isEditing ? leave.onBlur : undefined}
      onFocus={leave.onFocus}
    >
      {isEditing ? (
        <span className="flex items-center justify-end gap-1">
          <WorkbenchAmountField
            size="inline"
            value={value}
            unit={view.unit}
            placeholder={view.workedValue || '0'}
            inputRef={focusOnMount}
            unitOptions={view.units && unitChoices(view.units)}
            isInvalid={isInvalid}
            onValueChange={draft.type}
            onUnitChange={onUnitChange}
          />
          {view.canRemove && (
            <Tooltip content="Remove">
              <button
                type="button"
                tabIndex={0}
                aria-label="Remove this value"
                className="text-muted-foreground hover:text-danger-text"
                onMouseDown={event => event.preventDefault()}
                onClick={() => {
                  draft.discard();
                  onRemove();
                }}
              >
                <X aria-hidden className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          )}
        </span>
      ) : (
        <span className="inline-flex items-center justify-end gap-2">
          {fillCount > 0 && (
            <button
              type="button"
              className="whitespace-nowrap font-sans text-label-xs text-primary hover:underline"
              onClick={onFillOthers}
            >
              Same for {fillCount === 1 ? '1 other' : `${fillCount} others`}
            </button>
          )}
          <Tooltip content={wellTooltipContent(view.hoverLines)}>
            <button
              ref={returnRef}
              type="button"
              data-focus-name
              disabled={!view.isEditable}
              data-align="end"
              className="inline-edit font-mono text-data-sm"
              onClick={() => onEdit(true)}
            >
              {view.value.trim() ? (
                withPerLabwareKind(displayValue(view.value, view.unit), view.name)
              ) : view.workedValue ? (
                <span className="italic text-muted-foreground">
                  {withPerLabwareKind(displayValue(view.workedValue, view.unit), view.name)}
                </span>
              ) : view.isNeeded ? (
                <span className={NEEDED_TEXT}>needed</span>
              ) : view.isEditable ? (
                <span className="font-sans text-label-xs text-muted-foreground">to fill in</span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </button>
          </Tooltip>
        </span>
      )}
    </td>
  );
}

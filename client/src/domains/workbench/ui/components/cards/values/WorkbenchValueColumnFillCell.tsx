import { useState } from 'react';

import { useFocusLeave } from '../../../../hooks/useFocusLeave';
import { useTypedText } from '../../../../hooks/useTypedText';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { isUnreadableAmount } from '../../../../utils/formulas/quantities';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';

import { VALUE_HEAD_CELL } from './valueTableStyles';

interface WorkbenchValueColumnFillCellProps {
  countIn: (unit: string) => number;
  unit: string;
  onFinish: () => void;
  onFill: (value: string, unit: string) => void;
  onClose: () => void;
}

export function WorkbenchValueColumnFillCell({
  countIn,
  unit: startingUnit,
  onFinish,
  onFill,
  onClose,
}: WorkbenchValueColumnFillCellProps) {
  const [unit, setUnit] = useState(startingUnit);
  const draft = useTypedText(typed => {
    if (typed.trim() && !isUnreadableAmount(typed, unit)) onFill(typed.trim(), unit);
  });
  const value = draft.typed ?? '';
  const isInvalid = isUnreadableAmount(value, unit);
  const finish = () => {
    if (isInvalid) return;
    draft.finish();
    onClose();
  };
  const leave = useFocusLeave(finish);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      draft.discard();
      onFinish();
      onClose();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!isInvalid) onFinish();
      finish();
    }
  };

  return (
    <th
      className={VALUE_HEAD_CELL}
      onKeyDown={handleKeyDown}
      onBlur={leave.onBlur}
      onFocus={leave.onFocus}
    >
      <span className="inline-flex items-center gap-2 normal-case tracking-normal">
        <span className="font-sans text-label-xs font-normal text-muted-foreground">
          Fill {countIn(unit)} empty
        </span>
        <WorkbenchAmountField
          size="inline"
          value={value}
          unit={unit}
          placeholder="0"
          inputRef={focusOnMount}
          isInvalid={isInvalid}
          onValueChange={draft.type}
          onUnitChange={setUnit}
        />
      </span>
    </th>
  );
}

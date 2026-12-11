import { useState } from 'react';

import { useFocusLeave } from '../../../../hooks/useFocusLeave';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { isUnreadableAmount } from '../../../../utils/formulas/quantities';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';

import { VALUE_HEAD_CELL } from './valueTableStyles';

interface WorkbenchValueColumnFillCellProps {
  countIn: (unit: string) => number;
  unit: string;
  onFill: (value: string, unit: string) => void;
  onClose: () => void;
}

export function WorkbenchValueColumnFillCell({
  countIn,
  unit: startingUnit,
  onFill,
  onClose,
}: WorkbenchValueColumnFillCellProps) {
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState(startingUnit);
  const leave = useFocusLeave(onClose);
  const isInvalid = !!value.trim() && isUnreadableAmount(value, unit);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (value.trim() && !isInvalid) onFill(value.trim(), unit);
      else onClose();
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
          onValueChange={setValue}
          onUnitChange={setUnit}
        />
      </span>
    </th>
  );
}

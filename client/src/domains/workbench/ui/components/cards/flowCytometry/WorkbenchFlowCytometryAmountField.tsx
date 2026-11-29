import { dilutionFactor } from '../../../../utils/flowCytometry/flowCytometryPanel';
import { RATIO_NOTATION } from '../../../../utils/formulas/quantities';

import { FLOW_CYTOMETRY_FIELD } from './flowCytometryTableStyles';

import type { MarkerAmount } from '../../../../utils/flowCytometry/markerAmount';

interface WorkbenchFlowCytometryAmountFieldProps {
  amount: Pick<MarkerAmount, 'value' | 'unit' | 'label'>;
  placeholder?: string;
  isUnitShown?: boolean;
  name: string;
  onChange: (value: string) => void;
}

export function WorkbenchFlowCytometryAmountField({
  amount,
  placeholder: shownPlaceholder,
  isUnitShown = true,
  name,
  onChange,
}: WorkbenchFlowCytometryAmountFieldProps) {
  const isRatio = amount.unit === RATIO_NOTATION;
  const placeholder = shownPlaceholder ?? (isRatio ? 'N' : '');
  return (
    <span className="inline-flex items-center justify-end gap-0.5 font-mono">
      {isRatio && '1:'}
      <span className="inline-edit" data-align="end">
        <input
          value={amount.value}
          placeholder={placeholder}
          aria-label={`${amount.label} of ${name}`}
          spellCheck={false}
          autoComplete="off"
          className={`${FLOW_CYTOMETRY_FIELD} text-right font-mono`}
          style={{ width: `calc(${Math.max(1, (amount.value || placeholder).length)}ch + 2px)` }}
          onChange={event =>
            onChange(isRatio ? dilutionFactor(event.target.value) : event.target.value)
          }
        />
      </span>
      {isUnitShown && !isRatio && <span className="text-muted-foreground">{amount.unit}</span>}
    </span>
  );
}

import type { Ref } from 'react';

import { Input, Select, type SelectOption } from '@shared/ui';

import { PAIR_NOTATION, showsOneToPrefix } from '../../../../utils/formulas/quantities';
import { VALUE_UNIT_OPTIONS } from '../../../../utils/values/valueUnits';

type AmountFieldSize = 'inline' | 'xs' | 'sm';

const WIDTHS: Readonly<
  Record<AmountFieldSize, { number: string; ratioPart: string; unit: string }>
> = {
  inline: { number: 'w-[4.5rem]', ratioPart: 'w-10', unit: 'min-w-16' },
  xs: { number: 'w-20', ratioPart: 'w-10', unit: 'min-w-24' },
  sm: { number: 'w-24', ratioPart: 'w-12', unit: 'min-w-28' },
};
const NOTATION_TEXT = 'font-mono text-data-sm text-muted-foreground';

interface NumberBox {
  width: string;
  shown: string;
  hint?: string;
  name: string;
  onChange: (typed: string) => void;
  ref?: Ref<HTMLInputElement>;
}

interface WorkbenchValueAmountFieldProps {
  size: AmountFieldSize;
  value: string;
  unit: string;
  unitOptions?: readonly SelectOption[];
  isInvalid?: boolean;
  placeholder?: string;
  label?: string;
  fullWidth?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onValueChange: (value: string) => void;
  onValueBlur?: (value: string) => void;
  onUnitChange: (unit: string) => void;
}

export function WorkbenchValueAmountField({
  size,
  value,
  unit,
  unitOptions = VALUE_UNIT_OPTIONS,
  isInvalid = false,
  placeholder,
  label = 'Amount',
  fullWidth = false,
  inputRef,
  onValueChange,
  onValueBlur,
  onUnitChange,
}: WorkbenchValueAmountFieldProps) {
  const [first, second = ''] = value.split(':');
  const hasOneToPrefix = showsOneToPrefix(unit);
  const numberBox = ({ width, shown, hint, name, onChange, ref }: NumberBox) => (
    <span className={width}>
      <Input
        ref={ref}
        size={size}
        fullWidth
        state={isInvalid ? 'error' : 'default'}
        value={shown}
        placeholder={hint}
        aria-label={name}
        spellCheck={false}
        autoComplete="off"
        inputClassName="text-right font-mono"
        onFocus={event => event.currentTarget.select()}
        onBlur={event => onValueBlur?.(event.currentTarget.value)}
        onValueChange={onChange}
      />
    </span>
  );

  return (
    <span
      className={`items-center ${size === 'inline' ? 'gap-1' : 'gap-1.5'} ${fullWidth ? 'flex w-full' : 'inline-flex'}`}
    >
      {unit === PAIR_NOTATION ? (
        <>
          {numberBox({
            width: `flex-none ${WIDTHS[size].ratioPart}`,
            shown: first,
            hint: '10',
            name: `${label}, first part`,
            onChange: typed => onValueChange(`${typed}:${second}`),
            ref: inputRef,
          })}
          <span className={NOTATION_TEXT}>:</span>
          {numberBox({
            width: `flex-none ${WIDTHS[size].ratioPart}`,
            shown: second,
            hint: '1',
            name: `${label}, second part`,
            onChange: typed => onValueChange(`${first}:${typed}`),
          })}
        </>
      ) : (
        <>
          {hasOneToPrefix && <span className={NOTATION_TEXT}>1:</span>}
          {numberBox({
            width: fullWidth ? 'min-w-0 flex-1' : `flex-none ${WIDTHS[size].number}`,
            shown: value,
            hint: placeholder,
            name: label,
            onChange: onValueChange,
            ref: inputRef,
          })}
        </>
      )}
      {unitOptions.length > 0 ? (
        <span className={`flex-none ${WIDTHS[size].unit}`}>
          <Select
            size={size}
            options={[...unitOptions]}
            value={unit || null}
            placeholder="unit"
            aria-label={`${label}, unit`}
            onChange={next => onUnitChange(String(next ?? ''))}
          />
        </span>
      ) : (
        unit && !hasOneToPrefix && <span className={NOTATION_TEXT}>{unit}</span>
      )}
    </span>
  );
}

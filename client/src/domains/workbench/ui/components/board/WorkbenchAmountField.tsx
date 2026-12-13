import type { Ref } from 'react';

import { Input, Select, type SelectOption } from '@shared/ui';

import { PAIR_NOTATION, showsOneToPrefix } from '../../../utils/formulas/quantities';
import { VALUE_UNIT_OPTIONS } from '../../../utils/values/valueUnits';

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
  textChars?: number;
  onChange: (typed: string) => void;
  ref?: Ref<HTMLInputElement>;
}

interface WorkbenchAmountFieldProps {
  size: AmountFieldSize;
  value: string;
  unit: string;
  unitOptions?: readonly SelectOption[];
  isInvalid?: boolean;
  placeholder?: string;
  label?: string;
  fitsText?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onValueChange: (value: string) => void;
  onValueBlur?: (value: string) => void;
  onUnitChange: (unit: string) => void;
}

export function WorkbenchAmountField({
  size,
  value,
  unit,
  unitOptions = VALUE_UNIT_OPTIONS,
  isInvalid = false,
  placeholder,
  label = 'Amount',
  fitsText = false,
  inputRef,
  onValueChange,
  onValueBlur,
  onUnitChange,
}: WorkbenchAmountFieldProps) {
  const [first, second = ''] = value.split(':');
  const [firstHint, secondHint] = placeholder?.includes(':') ? placeholder.split(':') : ['10', '1'];
  const hasOneToPrefix = showsOneToPrefix(unit);
  const numberBox = ({ width, shown, hint, name, textChars, onChange, ref }: NumberBox) => (
    <span className={width}>
      <Input
        ref={ref}
        size={size}
        fullWidth={textChars === undefined}
        style={textChars === undefined ? undefined : { width: `${textChars}ch` }}
        state={isInvalid ? 'error' : 'default'}
        value={shown}
        placeholder={hint}
        aria-label={name}
        spellCheck={false}
        autoComplete="off"
        inputClassName={`text-right font-mono ${textChars === undefined ? '' : 'box-content max-w-full'}`}
        onFocus={event => event.currentTarget.select()}
        onBlur={event => onValueBlur?.(event.currentTarget.value)}
        onValueChange={onChange}
      />
    </span>
  );

  return (
    <span
      className={`items-center ${size === 'inline' ? 'gap-1' : 'gap-1.5'} ${fitsText ? 'flex min-w-0' : 'inline-flex'}`}
    >
      {unit === PAIR_NOTATION ? (
        <>
          {numberBox({
            width: `flex-none ${WIDTHS[size].ratioPart}`,
            shown: first,
            hint: firstHint,
            name: `${label}, first part`,
            onChange: typed => onValueChange(`${typed}:${second}`),
            ref: inputRef,
          })}
          <span className={NOTATION_TEXT}>:</span>
          {numberBox({
            width: `flex-none ${WIDTHS[size].ratioPart}`,
            shown: second,
            hint: secondHint,
            name: `${label}, second part`,
            onChange: typed => onValueChange(`${first}:${typed}`),
          })}
        </>
      ) : (
        <>
          {hasOneToPrefix && <span className={NOTATION_TEXT}>1:</span>}
          {numberBox({
            width: fitsText ? 'min-w-0' : `flex-none ${WIDTHS[size].number}`,
            shown: value,
            hint: placeholder,
            name: label,
            textChars: fitsText ? Math.max(value.length, placeholder?.length ?? 0, 1) : undefined,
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

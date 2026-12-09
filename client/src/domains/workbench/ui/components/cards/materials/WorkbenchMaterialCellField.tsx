import { Autocomplete, DatePicker, Input, Select } from '@shared/ui';

import { RATIO_NOTATION } from '../../../../utils/formulas/quantities';
import { CONJUGATE_FIELD } from '../../../../utils/materials/conjugateConflicts';
import { UNIT_PER_ITEM, fieldUnit } from '../../../../utils/materials/materialCatalog';
import { WorkbenchConjugateField } from '../../fluors/WorkbenchConjugateField';
import { WorkbenchValueAmountField } from '../values/WorkbenchValueAmountField';

import { choiceOptions, unitOptions } from './materialSelectOptions';

import type { FieldDefinition, MaterialItem } from '@odysseus/shared-schemas';

interface WorkbenchMaterialCellFieldProps {
  item: MaterialItem;
  definition: FieldDefinition;
  placeholder: string | undefined;
  isExpired: boolean;
  suggestions: (typed: string) => string[];
  onValueChange: (value: string) => void;
  onUnitChange: (unit: string) => void;
}

const SHORT_UNITS: Readonly<Record<string, string>> = { X: '×', [RATIO_NOTATION]: '' };

const shortUnit = (unit: string) => SHORT_UNITS[unit] ?? unit;
const MATERIAL_TEXT_FIELD = 'inline-edit-field text-body-sm text-foreground';

export function WorkbenchMaterialCellField({
  item,
  definition,
  placeholder,
  isExpired,
  suggestions,
  onValueChange,
  onUnitChange,
}: WorkbenchMaterialCellFieldProps) {
  const value = item.values[definition.key] ?? '';
  const label = definition.label;

  if (definition.kind === 'choice') {
    return (
      <Select
        size="xs"
        options={choiceOptions(definition.options)}
        value={value}
        aria-label={label}
        className="min-w-32"
        onChange={choice => onValueChange(String(choice ?? ''))}
      />
    );
  }

  if (definition.kind === 'date') {
    return (
      <DatePicker
        size="xs"
        value={value}
        state={isExpired ? 'error' : 'default'}
        clearable
        aria-label={label}
        onChange={onValueChange}
      />
    );
  }

  if (definition.kind === 'number') {
    const unit = fieldUnit(item, definition);
    const unitName = definition.nameByUnit?.[unit];
    const shownUnitName =
      unitName && unitName.toLowerCase() !== definition.label.toLowerCase() ? unitName : '';
    return (
      <span className="flex items-center justify-end gap-1">
        {definition.unit === UNIT_PER_ITEM ? (
          <WorkbenchValueAmountField
            size="xs"
            value={value}
            unit={unit}
            unitOptions={unitOptions(definition.units ?? [])}
            placeholder={placeholder}
            label={label}
            onValueChange={onValueChange}
            onUnitChange={onUnitChange}
          />
        ) : (
          <>
            {unit === RATIO_NOTATION && <span className="font-mono text-data-sm">1:</span>}
            <span className="w-[4.5rem] flex-none">
              <Input
                size="xs"
                fullWidth
                value={value}
                placeholder={placeholder}
                aria-label={label}
                spellCheck={false}
                inputClassName="text-right font-mono"
                onValueChange={onValueChange}
              />
            </span>
            <span className="text-body-sm text-muted-foreground">{shortUnit(unit)}</span>
          </>
        )}
        {shownUnitName && (
          <span className="text-body-sm text-muted-foreground">{shownUnitName}</span>
        )}
      </span>
    );
  }

  if (definition.key === CONJUGATE_FIELD) {
    return (
      <WorkbenchConjugateField
        value={value}
        label={label}
        includesOtherConjugates
        inputClassName={MATERIAL_TEXT_FIELD}
        onChange={onValueChange}
      />
    );
  }

  return (
    <Autocomplete
      value={value}
      options={suggestions(value).map(suggestion => ({ value: suggestion, label: suggestion }))}
      aria-label={label}
      inputClassName={MATERIAL_TEXT_FIELD}
      onChange={onValueChange}
    />
  );
}

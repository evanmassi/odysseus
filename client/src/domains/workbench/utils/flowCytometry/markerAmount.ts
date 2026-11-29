import { unitScale, type FieldDefinition, type MaterialItem } from '@odysseus/shared-schemas';

import { STOCK_FIELD } from '../dilutions/dilutionStock';
import { nameKey, type BoardName } from '../formulas/boardCalculation';
import { dimensionKey, displayValue, RATIO_NOTATION } from '../formulas/quantities';
import {
  AMOUNT_FIELD,
  fieldLabel,
  fieldName,
  fieldUnit,
  materialFields,
} from '../materials/materialCatalog';
import { ANTIBODY_DILUTION, STOCK_CONCENTRATION } from '../terms/termList';
import { lowerLead } from '../values/valueNames';

export interface MarkerAmount {
  field: FieldDefinition;
  value: string;
  unit: string;
  name: string;
  label: string;
  text: string;
}

export interface MarkerDose {
  perWell: string | undefined;
  problem: string | undefined;
}

const VOLUME = dimensionKey({ volume: 1 });

const isVolume = (unit: string) => dimensionKey(unitScale(unit)?.dimension ?? {}) === VOLUME;

export function markerAmount(item: MaterialItem): MarkerAmount | undefined {
  const field = materialFields(item).find(definition => definition.key === AMOUNT_FIELD);
  if (!field) return undefined;
  const value = item.values[AMOUNT_FIELD] ?? '';
  const unit = fieldUnit(item, field);
  return {
    field,
    value,
    unit,
    name: fieldName(item, field),
    label: fieldLabel(item, field),
    text: value.trim() ? displayValue(value, unit) : '',
  };
}

const DEFAULT_REAGENT_UNIT = 'µL';

export const REAGENT_UNITS = ['µL', '1:N', 'µg/mL', 'ng/mL'] as const;

export const reagentUnit = (plus: { unit?: string }, item: MaterialItem | undefined): string =>
  plus.unit ?? (item && markerAmount(item)?.unit) ?? DEFAULT_REAGENT_UNIT;

export const isUnitWithoutAmount = (
  plus: { amount?: string; unit?: string },
  item: MaterialItem
): boolean => !plus.amount?.trim() && reagentUnit(plus, item) !== reagentUnit({}, item);

export const NEEDS_AN_AMOUNT: MarkerDose = { perWell: undefined, problem: 'Needs an amount' };

const problemOnly = (problem: string): MarkerDose => ({
  perWell: undefined,
  problem,
});

function doseIn(
  item: MaterialItem,
  names: ReadonlyMap<string, BoardName>,
  volume: string | undefined,
  name: string,
  unit: string
): MarkerDose {
  if (unit === RATIO_NOTATION) {
    return { perWell: volume && `${volume} × ${name}`, problem: undefined };
  }
  if (isVolume(unit)) {
    return { perWell: name, problem: undefined };
  }
  const stockField = materialFields(item).find(definition => definition.key === STOCK_FIELD);
  const stock = stockField && fieldName(item, stockField);
  if (!stock || !item.values[STOCK_FIELD]?.trim() || !names.has(nameKey(stock))) {
    return problemOnly(
      `Needs ${item.name.trim()}'s ${lowerLead(STOCK_CONCENTRATION.word)} in Materials`
    );
  }
  return { perWell: volume && `${volume} × ${name} ÷ ${stock}`, problem: undefined };
}

export function markerDose(
  item: MaterialItem,
  names: ReadonlyMap<string, BoardName>,
  volume: string | undefined,
  ownAmount?: { name: string; unit: string }
): MarkerDose {
  if (ownAmount) return doseIn(item, names, volume, ownAmount.name, ownAmount.unit);
  const amount = markerAmount(item);
  if (!amount) return problemOnly(`${item.type} has no ${ANTIBODY_DILUTION.word} in Materials`);
  if (!amount.value.trim() || !names.has(nameKey(amount.name))) {
    return problemOnly(`Needs a ${lowerLead(amount.label)}: set it here or in Materials`);
  }
  return doseIn(item, names, volume, amount.name, amount.unit);
}

import {
  UNIT_REGISTRY,
  unitScale,
  type FieldDefinition,
  type MaterialItem,
  type UnitKind,
} from '@odysseus/shared-schemas';

import { unitKindLabel } from '@shared/utils/unitOptions';

import {
  AUTO_UNIT,
  FLOAT_NOISE_DIGITS,
  isSameDimension,
  MOI_NOTATION,
  PAIR_NOTATION,
  RATIO_NOTATION,
  readNumber,
} from '../formulas/quantities';
import { fieldUnit, UNIT_PER_ITEM } from '../materials/materialCatalog';

import type { SelectOption } from '@shared/ui';

interface UnitPlace {
  unit: string;
  units: readonly string[] | undefined;
}

export const fieldPlace = (
  material: Pick<MaterialItem, 'units'>,
  field: FieldDefinition
): { unit: string; units: readonly string[] } => ({
  unit: fieldUnit(material, field),
  units: field.unit === UNIT_PER_ITEM ? (field.units ?? []) : [],
});

const canPickUnit = (place: UnitPlace, unit: string) =>
  place.units === undefined || place.units.includes(unit);

function scaleBetween(unit: string, target: string): number | undefined {
  const from = unitScale(unit);
  const to = unitScale(target);
  return from && to && isSameDimension(from.dimension, to.dimension)
    ? from.factor / to.factor
    : undefined;
}

export const takesUnit = (place: UnitPlace, unit: string): boolean =>
  canPickUnit(place, unit) ||
  !unit ||
  unit === place.unit ||
  scaleBetween(unit, place.unit) !== undefined;

export function amountFor(
  place: UnitPlace,
  value: string,
  unit: string
): { value: string; unit?: string } | undefined {
  if (canPickUnit(place, unit)) return { value, unit };
  if (!unit || unit === place.unit) return { value };
  const scale = scaleBetween(unit, place.unit);
  const number = readNumber(value);
  if (scale === undefined || number === undefined) return undefined;
  return { value: String(Number((number * scale).toPrecision(FLOAT_NOISE_DIGITS))) };
}

const NOTATION_GROUP = 'Number & ratio';

const NOTATION_LABELS: ReadonlyArray<[string, string]> = [
  ['', 'none'],
  ['%', '%'],
  ['X', 'fold ×'],
  [RATIO_NOTATION, 'dilution 1:N'],
  [PAIR_NOTATION, 'ratio N:N'],
  [MOI_NOTATION, 'MOI'],
];

const NOTATION_IDS = new Set(NOTATION_LABELS.map(([id]) => id));

const VALUE_UNIT_KINDS: readonly UnitKind[] = [
  'volume',
  'mass',
  'cell-count',
  'count-conc',
  'mass-conc',
  'molarity',
  'molar-mass',
  'time',
  'temperature',
  'g-force',
  'rotor-speed',
];

export const VALUE_UNIT_OPTIONS: readonly SelectOption[] = [
  ...NOTATION_LABELS.map(([value, label]) => ({ value, label, group: NOTATION_GROUP })),
  ...VALUE_UNIT_KINDS.flatMap(kind =>
    UNIT_REGISTRY.filter(
      unit => unit.kind === kind && unitScale(unit.id) && !NOTATION_IDS.has(unit.id)
    ).map(unit => ({ value: unit.id, label: unit.label, group: unitKindLabel(kind) }))
  ),
];

export const valueUnitLabel = (unit: string): string =>
  NOTATION_LABELS.find(([id]) => id === unit)?.[1] ?? unit;

export const unitChoices = (units: readonly string[]): SelectOption[] =>
  units.map(unit => ({ value: unit, label: valueUnitLabel(unit) }));

const FORMULA_EXCLUDED_UNITS = new Set(['', '°C']);

export const CALCULATION_UNIT_OPTIONS: readonly SelectOption[] = [
  { value: AUTO_UNIT, label: 'auto', group: NOTATION_GROUP },
  ...VALUE_UNIT_OPTIONS.filter(option => !FORMULA_EXCLUDED_UNITS.has(String(option.value))),
];

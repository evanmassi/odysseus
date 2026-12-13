import {
  UNIT_REGISTRY,
  formatScientific,
  parseNumberInput,
  unitScale,
  type UnitDimension,
} from '@odysseus/shared-schemas';

import { unitKindLabel } from '@shared/utils/unitOptions';

export interface Quantity {
  magnitude: number;
  dimension: UnitDimension;
}

export interface FormattedQuantity {
  text: string;
  unrounded: string;
  error?: string;
}

export const AUTO_UNIT = 'auto';
export const RATIO_NOTATION = '1:N';
export const PAIR_NOTATION = 'N:N';
export const MOI_NOTATION = 'MOI';
export const DILUTION_FACTOR_NOTATION = '1:DF';
export const FOLD_UNIT = 'X';
const NO_DIMENSION: UnitDimension = {};

const AUTO_DISPLAY_UNITS = [
  ['mL', 'µL'],
  ['mg', 'µg', 'ng', 'pg'],
  ['mg/mL', 'µg/mL', 'ng/mL', 'pg/mL'],
  ['mM', 'µM', 'nM', 'pM'],
  ['h', 'min'],
  ['cells'],
  ['cells/mL'],
];

export function dimensionKey(dimension: UnitDimension): string {
  return Object.entries(dimension)
    .filter(([, power]) => power)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([base, power]) => `${base}:${power}`)
    .join('|');
}

export const isSameDimension = (a: UnitDimension, b: UnitDimension): boolean =>
  dimensionKey(a) === dimensionKey(b);

export function combineDimensions(a: UnitDimension, b: UnitDimension, sign: 1 | -1): UnitDimension {
  const combined: Record<string, number> = { ...a };
  for (const [base, power] of Object.entries(b))
    combined[base] = (combined[base] ?? 0) + sign * (power ?? 0);
  return Object.fromEntries(Object.entries(combined).filter(([, power]) => power));
}

const DIMENSION_WORDS = new Map<string, string>();
for (const unit of UNIT_REGISTRY) {
  const scale = unitScale(unit.id);
  const key = scale && dimensionKey(scale.dimension);
  if (key && !DIMENSION_WORDS.has(key))
    DIMENSION_WORDS.set(key, unitKindLabel(unit.kind).toLowerCase());
}

export function describeDimension(dimension: UnitDimension): string {
  const key = dimensionKey(dimension);
  if (!key) return 'plain number';
  return DIMENSION_WORDS.get(key) ?? `mixed unit (${key.replace(/\|/g, ' · ')})`;
}

const SCIENTIFIC_FROM = 1e4;
const SCIENTIFIC_BELOW = 1e-3;
const PLAIN_NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;

const SMALLEST_PLAIN_STRING = 1e-6;

export function shortNumber(value: number): string {
  const rounded = Number(value.toPrecision(3));
  const size = Math.abs(rounded);
  if (size === 0 || size >= SMALLEST_PLAIN_STRING) return String(rounded);
  // PITFALL: String() switches to "1e-7" below 1e-6, so tiny numbers are written out with toFixed.
  return rounded.toFixed(2 - Math.floor(Math.log10(size))).replace(/\.?0+$/, '');
}

const FLOAT_NOISE_DIGITS = 12;

export const withoutFloatNoise = (value: number): number =>
  Number(value.toPrecision(FLOAT_NOISE_DIGITS));

function ratioPart(value: number): string {
  const settled = withoutFloatNoise(value);
  return Number.isInteger(settled) ? String(settled) : shortNumber(value);
}

export const formatRatio = (value: number): string =>
  value >= 1 ? `${ratioPart(value)}:1` : `1:${ratioPart(1 / value)}`;

const isScientificSize = (size: number) => size >= SCIENTIFIC_FROM || size < SCIENTIFIC_BELOW;

const isCount = (dimension: UnitDimension) => dimension.count === 1;

const isCountUnit = (unit: string) => {
  const scale = unitScale(unit);
  return !!scale && isCount(scale.dimension);
};

function readableNumberText(text: string, unit: string): string {
  if (!PLAIN_NUMBER.test(text) || !isCountUnit(unit)) return text;
  const value = Number(text);
  const isShort = Number.isInteger(value) && Math.abs(value) < SCIENTIFIC_FROM;
  return isShort ? text : formatCount(value);
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '?';
  if (value === 0) return '0';
  if (Number.isInteger(value)) return String(value);
  return shortNumber(value);
}

export function formatCount(value: number): string {
  const size = Math.abs(value);
  return Number.isFinite(value) && size !== 0 && isScientificSize(size)
    ? formatScientific(value)
    : formatNumber(value);
}

export const formatNumberIn = (value: number, unit: string): string =>
  isCountUnit(unit) ? formatCount(value) : formatNumber(value);

export function readNumber(text: string): number | undefined {
  const parsed = parseNumberInput(text);
  return parsed.success ? parsed.value : undefined;
}

const NUMBER_IN_TEXT =
  /[-+]?(?:\d(?:[\d,]*\d)?(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+|\s*[xX×*]\s*10\^[-+]?\d+|[kKmMbBtT](?![A-Za-z]))?/g;

export const numbersInText = (text: string) =>
  [...text.matchAll(NUMBER_IN_TEXT)].flatMap(match => {
    const value = readNumber(match[0]);
    return value === undefined ? [] : [{ index: match.index ?? 0, text: match[0], value }];
  });

export function readPair(text: string): number | undefined {
  const [first, second] = text.split(':').map(readNumber);
  return first !== undefined && second !== undefined && second > 0 ? first / second : undefined;
}

const scaleOf = (unit: string) => unitScale(unit) ?? { factor: 1, dimension: NO_DIMENSION };

export function quantityOf(value: string, unit: string): Quantity | undefined {
  if (unit === PAIR_NOTATION) {
    const ratio = readPair(value);
    return ratio === undefined ? undefined : { magnitude: ratio, dimension: NO_DIMENSION };
  }
  const number = readNumber(value);
  if (number === undefined) return undefined;
  if (unit === RATIO_NOTATION) {
    return number > 0 ? { magnitude: 1 / number, dimension: NO_DIMENSION } : undefined;
  }
  const { factor, dimension } = scaleOf(unit);
  return { magnitude: number * factor, dimension };
}

export const isUnreadableAmount = (value: string, unit: string) =>
  !!value.trim() && quantityOf(value, unit === PAIR_NOTATION ? unit : '') === undefined;

export const showsOneToPrefix = (unit: string) =>
  unit === RATIO_NOTATION || unit === DILUTION_FACTOR_NOTATION;

export function workingValue(value: string, unit: string): string {
  return unit === DILUTION_FACTOR_NOTATION ? value.trim() : displayValue(value, unit);
}

const ATTACHED_UNITS: Readonly<Record<string, string>> = { '%': '%', '°C': '°C', '× g': '×g' };

export const withUnit = (number: string, unit: string): string =>
  !unit
    ? number
    : unit in ATTACHED_UNITS
      ? `${number}${ATTACHED_UNITS[unit]}`
      : `${number} ${unit}`;

export function unroundedValue(value: string, unit: string): string {
  const text = value.trim();
  if (showsOneToPrefix(unit)) return `1:${text}`;
  if (unit === PAIR_NOTATION) return text.replace(/\s*:\s*/, ':');
  if (unit === MOI_NOTATION) return `${MOI_NOTATION} ${text}`;
  if (unit === FOLD_UNIT) return `${text}×`;
  return withUnit(text, unit);
}

export const displayValue = (value: string, unit: string): string =>
  unroundedValue(readableNumberText(value.trim(), unit), unit);

export function readableAmount(value: string, unit: string): string {
  const scales = AUTO_DISPLAY_UNITS.some(units => units.includes(unit));
  const quantity = scales ? quantityOf(value, unit) : undefined;
  return quantity ? autoFormat(quantity) : displayValue(value, unit);
}

export function autoUnit(quantity: Quantity): string | undefined {
  const key = dimensionKey(quantity.dimension);
  const candidates = AUTO_DISPLAY_UNITS.find(
    units => dimensionKey(scaleOf(units[0]).dimension) === key
  );
  if (!candidates) return undefined;
  const size = Math.abs(quantity.magnitude);
  return size === 0
    ? candidates[Math.min(1, candidates.length - 1)]
    : (candidates.find(id => size / scaleOf(id).factor >= 1) ?? candidates[candidates.length - 1]);
}

const formatted = (
  value: number,
  rounded: (value: number) => string,
  inText: (number: string) => string
): FormattedQuantity => ({
  text: inText(rounded(value)),
  unrounded: inText(String(withoutFloatNoise(value))),
});

const formattedIn = ({ magnitude }: Quantity, unit: string): FormattedQuantity =>
  formatted(
    magnitude / scaleOf(unit).factor,
    value => formatNumberIn(value, unit),
    number => withUnit(number, unit)
  );

function autoFormatted(quantity: Quantity): FormattedQuantity {
  const unit = autoUnit(quantity);
  if (unit) return formattedIn(quantity, unit);
  const { magnitude, dimension } = quantity;
  const kind = dimensionKey(dimension) ? ` (${describeDimension(dimension)})` : '';
  return formatted(
    magnitude,
    isCount(dimension) ? formatCount : formatNumber,
    number => `${number}${kind}`
  );
}

export const autoFormat = (quantity: Quantity): string => autoFormatted(quantity).text;

export const isNotation = (unit: string) => unit === RATIO_NOTATION || unit === PAIR_NOTATION;

const misfit = (error: string): FormattedQuantity => ({ text: '?', unrounded: '?', error });

export function formatQuantityIn(quantity: Quantity, unit: string): FormattedQuantity {
  if (!unit || unit === AUTO_UNIT) return autoFormatted(quantity);
  const target = isNotation(unit) ? NO_DIMENSION : unitScale(unit)?.dimension;
  if (!target) return misfit(`${unit} can't be calculated with`);
  if (!isSameDimension(target, quantity.dimension)) {
    return misfit(
      `Works out to a ${describeDimension(quantity.dimension)} (${autoFormat(quantity)}), not ${unit}`
    );
  }
  const { magnitude } = quantity;
  if (isNotation(unit) && !(magnitude > 0)) {
    return misfit('The ratio needs to be greater than 0');
  }
  const isBelowOne = unit === PAIR_NOTATION && magnitude < 1;
  if (unit === RATIO_NOTATION || isBelowOne)
    return formatted(1 / magnitude, shortNumber, number => `1:${number}`);
  if (unit === PAIR_NOTATION) return formatted(magnitude, shortNumber, number => `${number}:1`);
  if (unit === FOLD_UNIT) return formatted(magnitude, formatNumber, number => `${number}×`);
  return formattedIn(quantity, unit);
}

export const FORMULA_LITERAL_UNITS = UNIT_REGISTRY.filter(
  unit => unit.id !== FOLD_UNIT && !unit.id.startsWith('×') && unitScale(unit.id)
)
  .map(unit => unit.id)
  .sort((a, b) => b.length - a.length);

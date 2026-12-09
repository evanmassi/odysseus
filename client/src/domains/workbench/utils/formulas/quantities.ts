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

export type FormattedQuantity = { text: string } | { error: string };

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

const plainNumber = (value: number) => String(Number(value.toPrecision(3)));

const FLOAT_NOISE_DIGITS = 12;

function ratioPart(value: number): string {
  const settled = Number(value.toPrecision(FLOAT_NOISE_DIGITS));
  return Number.isInteger(settled) ? String(settled) : plainNumber(value);
}

export const formatRatio = (value: number): string =>
  value >= 1 ? `${ratioPart(value)}:1` : `1:${ratioPart(1 / value)}`;

const isScientificSize = (size: number) => size >= SCIENTIFIC_FROM || size < SCIENTIFIC_BELOW;

function readableNumberText(text: string): string {
  if (!PLAIN_NUMBER.test(text)) return text;
  const value = Number(text);
  return value !== 0 && isScientificSize(Math.abs(value)) ? formatScientific(value) : text;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '?';
  const size = Math.abs(value);
  if (size === 0) return '0';
  if (isScientificSize(size)) return formatScientific(value);
  if (Number.isInteger(value)) return String(value);
  return String(parseFloat(value.toPrecision(3)));
}

export function readNumber(text: string): number | undefined {
  const parsed = parseNumberInput(text);
  return parsed.success ? parsed.value : undefined;
}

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
  return unit === DILUTION_FACTOR_NOTATION
    ? readableNumberText(value.trim())
    : displayValue(value, unit);
}

const ATTACHED_UNITS: Readonly<Record<string, string>> = { '%': '%', '°C': '°C', '× g': '×g' };

export const withUnit = (number: string, unit: string): string =>
  !unit
    ? number
    : unit in ATTACHED_UNITS
      ? `${number}${ATTACHED_UNITS[unit]}`
      : `${number} ${unit}`;

export function displayValue(value: string, unit: string): string {
  const text = value.trim();
  if (showsOneToPrefix(unit)) return `1:${text}`;
  if (unit === PAIR_NOTATION) return text.replace(/\s*:\s*/, ':');
  const readable = readableNumberText(text);
  if (unit === MOI_NOTATION) return `${MOI_NOTATION} ${readable}`;
  if (unit === FOLD_UNIT) return `${readable}×`;
  return withUnit(readable, unit);
}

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

export function autoFormat(quantity: Quantity): string {
  const unit = autoUnit(quantity);
  if (unit) return withUnit(formatNumber(quantity.magnitude / scaleOf(unit).factor), unit);
  const number = formatNumber(quantity.magnitude);
  const key = dimensionKey(quantity.dimension);
  return key ? `${number} (${describeDimension(quantity.dimension)})` : number;
}

const isNotation = (unit: string) => unit === RATIO_NOTATION || unit === PAIR_NOTATION;

export function formatQuantityIn(quantity: Quantity, unit: string): FormattedQuantity {
  if (!unit || unit === AUTO_UNIT) return { text: autoFormat(quantity) };
  const target = isNotation(unit) ? NO_DIMENSION : unitScale(unit)?.dimension;
  if (!target) return { error: `${unit} can't be calculated with` };
  if (!isSameDimension(target, quantity.dimension)) {
    return {
      error: `Works out to a ${describeDimension(quantity.dimension)} (${autoFormat(quantity)}), not ${unit}`,
    };
  }
  const { magnitude } = quantity;
  if (unit === RATIO_NOTATION) return { text: `1:${plainNumber(1 / magnitude)}` };
  if (unit === PAIR_NOTATION) {
    return {
      text: magnitude >= 1 ? `${plainNumber(magnitude)}:1` : `1:${plainNumber(1 / magnitude)}`,
    };
  }
  if (unit === FOLD_UNIT) return { text: `${formatNumber(magnitude)}×` };
  return { text: withUnit(formatNumber(magnitude / scaleOf(unit).factor), unit) };
}

export const FORMULA_LITERAL_UNITS = UNIT_REGISTRY.filter(
  unit => unit.id !== FOLD_UNIT && !unit.id.startsWith('×') && unitScale(unit.id)
)
  .map(unit => unit.id)
  .sort((a, b) => b.length - a.length);

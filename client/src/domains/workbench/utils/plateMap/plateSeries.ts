import { findReferenced, quantityOfName, type SolvedBoard } from '../formulas/boardCalculation';
import { readReference } from '../formulas/nameReferences';
import {
  AUTO_UNIT,
  autoUnit,
  displayValue,
  formatRatio,
  isNotation,
  MOI_NOTATION,
  numbersInText,
  PAIR_NOTATION,
  RATIO_NOTATION,
  readNumber,
  readPair,
  shortNumber,
  unroundedValue,
} from '../formulas/quantities';
import { amountUnit, readTypedAmount } from '../units/textAmounts';

import type { PlateLine, PlateMap, Protocol, ProtocolSeries } from '@odysseus/shared-schemas';

export type StepSeries = Extract<ProtocolSeries, { top: string }>;

export interface PointAmount {
  amount: string;
  unit: string;
  unrounded?: number;
}

const RATIO_LEAD = /1\s*:\s*(?=\d)/;

export function dilutionFactorOf(text: string): number {
  const lead = RATIO_LEAD.exec(text);
  const [number] = numbersInText(lead ? text.slice(lead.index + lead[0].length) : text);
  return number?.value ?? NaN;
}

interface SeriesPart {
  text: string;
  unrounded: string;
  isName: boolean;
}

export function readSeriesPart(board: SolvedBoard, text: string): SeriesPart {
  const reference = readReference(text);
  const entry = findReferenced(board, reference);
  const result = entry && board.results.get(entry.id);
  if (entry?.kind === 'value') {
    return {
      text: displayValue(entry.value, entry.unit),
      unrounded: unroundedValue(entry.value, entry.unit),
      isName: true,
    };
  }
  if (result?.status === 'ok') {
    const { text: shown, unrounded } = result.output;
    return { text: shown, unrounded, isName: true };
  }
  return { text: reference.name, unrounded: reference.name, isName: false };
}

export function namedUnit(board: SolvedBoard, text: string): string | undefined {
  const entry = findReferenced(board, readReference(text));
  if (entry?.kind === 'value') return entry.unit;
  if (entry?.kind !== 'calculation') return undefined;
  if (entry.unit && entry.unit !== AUTO_UNIT) return entry.unit;
  const quantity = quantityOfName(board, entry);
  return quantity && (autoUnit(quantity) ?? '');
}

export const readsSeriesAlike = (
  seriesList: readonly ProtocolSeries[],
  a: SolvedBoard,
  b: SolvedBoard
): boolean =>
  a === b ||
  seriesList.every(
    series =>
      'typedValues' in series ||
      [series.top, series.dilutionFactor].every(text => {
        const before = readSeriesPart(a, text);
        const after = readSeriesPart(b, text);
        return before.unrounded === after.unrounded && before.isName === after.isName;
      })
  );

export const seriesDilutionFactor = (series: StepSeries, board: SolvedBoard): number =>
  dilutionFactorOf(readSeriesPart(board, series.dilutionFactor).unrounded);

export type SeriesDirection = PlateMap['seriesDirections'][string];

const DIRECTION_ARROWS: Readonly<Record<SeriesDirection, string>> = {
  right: '→',
  down: '↓',
  left: '←',
  up: '↑',
};

const NUMBER_STAND_IN = '#';

function withoutUnit(shown: string, unit: string): string | undefined {
  const [before, after] = unroundedValue(NUMBER_STAND_IN, unit).split(NUMBER_STAND_IN);
  return shown.startsWith(before) && shown.endsWith(after)
    ? shown.slice(before.length, shown.length - after.length)
    : undefined;
}

function topAmount(series: StepSeries, board: SolvedBoard) {
  const { text, unrounded, isName } = readSeriesPart(board, series.top);
  if (!isName) {
    const typed = series.unit ? undefined : readTypedAmount(text);
    return typed
      ? { text: typed.value, unrounded: typed.value, unit: typed.unit }
      : { text, unrounded, unit: series.unit };
  }
  if (isNotation(series.unit)) return { text, unrounded, unit: series.unit };
  const unit = namedUnit(board, series.top) ?? '';
  const bareText = withoutUnit(text, unit);
  const bareUnrounded = withoutUnit(unrounded, unit);
  return bareText !== undefined && bareUnrounded !== undefined
    ? { text: bareText, unrounded: bareUnrounded, unit }
    : { text, unrounded, unit: '' };
}

function readTop(series: StepSeries, board: SolvedBoard) {
  const { text, unrounded, unit } = topAmount(series, board);
  const whole = readTypedAmount(unrounded) ? undefined : readNumber(unrounded);
  const numbers =
    whole === undefined ? numbersInText(unrounded) : [{ index: 0, text: unrounded, value: whole }];
  return {
    text,
    unrounded,
    unit,
    number: unit === RATIO_NOTATION ? numbers.at(-1) : numbers[0],
  };
}

export function pointAmount(
  series: ProtocolSeries,
  point: number,
  board: SolvedBoard
): PointAmount {
  if ('typedValues' in series) return { amount: series.typedValues[point] ?? '', unit: '' };
  const { text, unrounded, unit, number } = readTop(series, board);
  const top = unit === PAIR_NOTATION ? readPair(unrounded) : number?.value;
  const dilutionFactor = seriesDilutionFactor(series, board);
  if (!top || !number || !(dilutionFactor > 0)) return { amount: text, unit, unrounded: top };
  const step = dilutionFactor ** point;
  const value = unit === RATIO_NOTATION ? top * step : top / step;
  if (unit === PAIR_NOTATION) return { amount: formatRatio(value), unit, unrounded: value };
  if (unit === RATIO_NOTATION) return { amount: shortNumber(value), unit, unrounded: value };
  const before = unrounded.slice(0, number.index);
  const after = unrounded.slice(number.index + number.text.length);
  return { amount: `${before}${shortNumber(value)}${after}`, unit, unrounded: value };
}

export function wellAmount(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): PointAmount | undefined {
  const entry = card.samples[key]?.[line.id];
  if (!entry) return undefined;
  const series = entry.seriesId === undefined ? undefined : seriesById[entry.seriesId];
  return series
    ? pointAmount(series, entry.seriesPoint ?? 0, board)
    : { amount: entry.amount?.trim() ?? '', unit: entry.unit ?? '' };
}

export function seriesSummary(
  series: ProtocolSeries,
  direction: SeriesDirection | undefined,
  board: SolvedBoard
): string {
  const arrow = direction ? DIRECTION_ARROWS[direction] : '';
  if ('typedValues' in series)
    return [series.typedValues.join(', '), arrow].filter(Boolean).join(' ');
  const top = pointAmount(series, 0, board);
  const dilutionFactor = readSeriesPart(board, series.dilutionFactor).text;
  if (top.unit === PAIR_NOTATION) {
    return [
      top.amount,
      dilutionFactor && `÷${dilutionFactorOf(dilutionFactor) || dilutionFactor}`,
      arrow,
    ]
      .filter(Boolean)
      .join(' ');
  }
  return [
    top.amount && displayValue(top.amount, top.unit),
    dilutionFactor && `1:${dilutionFactorOf(dilutionFactor) || dilutionFactor}`,
    arrow,
  ]
    .filter(Boolean)
    .join(', ');
}

export const stepSeriesUnit = (series: StepSeries): string =>
  series.unit || (readTypedAmount(series.top)?.unit ?? '');

export function seriesTop(
  series: StepSeries,
  board: SolvedBoard
): { value: number; unit: string } | undefined {
  const { unrounded, unit, number } = readTop(series, board);
  if (unit === PAIR_NOTATION) {
    const ratio = readPair(unrounded);
    return ratio === undefined ? undefined : { value: ratio, unit };
  }
  const lead = number && unrounded.slice(0, number.index).trim();
  if (!number || unit === MOI_NOTATION || (lead && unit !== RATIO_NOTATION)) return undefined;
  const typedUnit = unrounded.slice(number.index + number.text.length).trim();
  return { value: number.value, unit: unit || (amountUnit(typedUnit, number.value) ?? typedUnit) };
}

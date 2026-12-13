import { findReferenced, type SolvedBoard } from '../formulas/boardCalculation';
import { readReference } from '../formulas/nameReferences';
import {
  displayValue,
  formatRatio,
  numbersInText,
  PAIR_NOTATION,
  RATIO_NOTATION,
  readNumber,
  readPair,
  shortNumber,
} from '../formulas/quantities';
import { amountUnit, readTypedAmount } from '../units/textAmounts';

import type { PlateLine, PlateMap, Protocol, ProtocolSeries } from '@odysseus/shared-schemas';

export type StepSeries = Extract<ProtocolSeries, { top: string }>;

export interface PointAmount {
  amount: string;
  unit: string;
}

const RATIO_LEAD = /1\s*:\s*(?=\d)/;

export function dilutionFactorOf(text: string): number {
  const lead = RATIO_LEAD.exec(text);
  const [number] = numbersInText(lead ? text.slice(lead.index + lead[0].length) : text);
  return number?.value ?? NaN;
}

export function readSeriesPart(board: SolvedBoard, text: string) {
  const reference = readReference(text);
  const entry = findReferenced(board, reference);
  const result = entry && board.results.get(entry.id);
  if (entry?.kind === 'value') return { text: displayValue(entry.value, entry.unit), isName: true };
  if (result?.status === 'ok') return { text: result.output.text, isName: true };
  return { text: reference.name, isName: false };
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
        return before.text === after.text && before.isName === after.isName;
      })
  );

export type SeriesDirection = PlateMap['seriesDirections'][string];

const DIRECTION_ARROWS: Readonly<Record<SeriesDirection, string>> = {
  right: '→',
  down: '↓',
  left: '←',
  up: '↑',
};

function readTop(series: StepSeries, board: SolvedBoard) {
  const { text, isName } = readSeriesPart(board, series.top);
  const isRatio = series.unit === RATIO_NOTATION;
  const typedWhole = isName || readTypedAmount(text) ? undefined : readNumber(text);
  const numbers =
    typedWhole === undefined ? numbersInText(text) : [{ index: 0, text, value: typedWhole }];
  return {
    text,
    isRatio,
    unit: isName && !isRatio ? '' : series.unit,
    number: isRatio ? numbers.at(-1) : numbers[0],
  };
}

export function pointAmount(
  series: ProtocolSeries,
  point: number,
  board: SolvedBoard
): PointAmount {
  if ('typedValues' in series) return { amount: series.typedValues[point] ?? '', unit: '' };
  const { text, isRatio, unit, number } = readTop(series, board);
  const dilutionFactor = dilutionFactorOf(readSeriesPart(board, series.dilutionFactor).text);
  if (series.unit === PAIR_NOTATION) {
    const ratio = readPair(text);
    return ratio && dilutionFactor > 0
      ? { amount: formatRatio(ratio / dilutionFactor ** point), unit: series.unit }
      : { amount: text, unit: series.unit };
  }
  if (!number || !(dilutionFactor > 0)) return { amount: text, unit };
  if (isRatio) return { amount: shortNumber(number.value * dilutionFactor ** point), unit };
  const amount =
    text.slice(0, number.index) +
    shortNumber(number.value / dilutionFactor ** point) +
    text.slice(number.index + number.text.length);
  return { amount, unit };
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
  if (series.unit === PAIR_NOTATION) {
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

export const seriesDilutionFactor = (series: StepSeries, board: SolvedBoard) =>
  dilutionFactorOf(readSeriesPart(board, series.dilutionFactor).text);

export const stepSeriesUnit = (series: StepSeries): string =>
  series.unit || (readTypedAmount(series.top)?.unit ?? '');

export function seriesTop(
  series: StepSeries,
  board: SolvedBoard
): { value: number; unit: string } | undefined {
  const { text, isRatio, unit, number } = readTop(series, board);
  if (series.unit === PAIR_NOTATION) {
    const ratio = readPair(text);
    return ratio === undefined ? undefined : { value: ratio, unit: series.unit };
  }
  if (!number || (!isRatio && text.slice(0, number.index).trim())) return undefined;
  const typedUnit = text.slice(number.index + number.text.length).trim();
  return { value: number.value, unit: unit || (amountUnit(typedUnit, number.value) ?? typedUnit) };
}

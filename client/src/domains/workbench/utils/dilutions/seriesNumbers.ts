import { readReference } from '../formulas/nameReferences';
import { DILUTION_FACTOR_NOTATION, isUnreadableAmount, readNumber } from '../formulas/quantities';
import { LARGEST_PLATE_WELLS } from '../plateMap/labwareCatalog';
import {
  dilutionFactorOf,
  namedUnit,
  readSeriesPart,
  seriesUnit,
  typedAmount,
  type StepSeries,
} from '../plateMap/plateSeries';
import { inheritedSeriesValue } from '../plateMap/seriesValues';
import {
  DILUTION_FACTOR,
  POINTS,
  REPLICATES,
  TOP_CONCENTRATION,
  type Term,
} from '../terms/termList';
import { seriesTopTerm } from '../terms/termLookup';
import { lowerLead } from '../values/valueNames';

import type { DilutionRun } from './dilutionRuns';
import type { KindIndex, SolvedBoard } from '../formulas/boardCalculation';

export type SeriesField = 'top' | 'dilutionFactor' | 'points' | 'replicates';

export type CountField = Extract<SeriesField, 'points' | 'replicates'>;

export interface SeriesNumber {
  field: SeriesField;
  id: string;
  term: Term;
  name: string;
  value: string;
  unit: string;
  counted: number | undefined;
  isInherited: boolean;
}

export const SERIES_FIELDS: readonly SeriesField[] = [
  'top',
  'dilutionFactor',
  'points',
  'replicates',
];

export const STARTS_WITH_NUMBER = /^\s*[-+]?\.?\d/;

export const seriesNumberId = (run: DilutionRun, field: SeriesField): string =>
  `series:${run.key}:${field}`;

export function plateCounts(run: DilutionRun): Record<CountField, number | undefined> {
  if (!run.replicatesByPoint.size) return { points: undefined, replicates: undefined };
  return {
    points: Math.max(...run.replicatesByPoint.keys()) + 1,
    replicates: Math.max(...run.replicatesByPoint.values()),
  };
}

export const typedCount = (text: string | undefined): number | undefined => {
  const count = text === undefined ? undefined : readNumber(text);
  return count !== undefined && Number.isInteger(count) && count > 0 && count <= LARGEST_PLATE_WELLS
    ? count
    : undefined;
};

const inheritedIn = (run: DilutionRun, field: SeriesField, kinds: KindIndex) =>
  run.series[field]?.trim() ? undefined : inheritedSeriesValue(kinds, run.series, field);

const inheritedCount = (run: DilutionRun, field: CountField, kinds: KindIndex) =>
  typedCount(inheritedIn(run, field, kinds)?.value);

export function runCounts(
  run: DilutionRun,
  kinds: KindIndex
): Record<CountField, number | undefined> {
  const counted = plateCounts(run);
  const countOf = (field: CountField) =>
    typedCount(run.series[field]) ?? inheritedCount(run, field, kinds) ?? counted[field];
  return { points: countOf('points'), replicates: countOf('replicates') };
}

export function seriesNumbers(run: DilutionRun, tag: string, kinds: KindIndex): SeriesNumber[] {
  const { series, subject } = run;
  const numbers: SeriesNumber[] = [];
  const add = (
    term: Term,
    number: Pick<SeriesNumber, 'field' | 'value' | 'unit' | 'counted' | 'isInherited'>
  ) =>
    numbers.push({
      ...number,
      id: seriesNumberId(run, number.field),
      term,
      name: `${subject} ${lowerLead(term.word)}${tag}`,
    });
  const inheritedTop = inheritedIn(run, 'top', kinds);
  const top = STARTS_WITH_NUMBER.test(series.top)
    ? typedAmount(series.top, series.unit)
    : inheritedTop;
  if (top) {
    add(seriesTopTerm(top.unit), {
      field: 'top',
      value: top.value,
      unit: top.unit,
      counted: undefined,
      isInherited: !!inheritedTop,
    });
  }
  const inheritedFactor = inheritedIn(run, 'dilutionFactor', kinds);
  const dilutionFactor = inheritedFactor?.value ?? series.dilutionFactor;
  if (STARTS_WITH_NUMBER.test(dilutionFactor)) {
    add(DILUTION_FACTOR, {
      field: 'dilutionFactor',
      value: String(dilutionFactorOf(dilutionFactor)),
      unit: DILUTION_FACTOR_NOTATION,
      counted: undefined,
      isInherited: !!inheritedFactor,
    });
  }
  const counted = plateCounts(run);
  const counts = runCounts(run, kinds);
  for (const [field, term] of [
    ['points', POINTS],
    ['replicates', REPLICATES],
  ] as const) {
    add(term, {
      field,
      value: counts[field] === undefined ? '' : String(counts[field]),
      unit: '',
      counted: counted[field],
      isInherited: inheritedCount(run, field, kinds) !== undefined,
    });
  }
  return numbers;
}

export const isTypedCount = (run: DilutionRun, field: CountField): boolean =>
  typedCount(run.series[field]) !== undefined;

export function seriesTopWord(series: StepSeries, board: SolvedBoard): string {
  const unit = seriesUnit(series, board);
  const hasTop =
    namedUnit(board, series.top) !== undefined ||
    STARTS_WITH_NUMBER.test(series.top) ||
    inheritedSeriesValue(board.kinds, series, 'top') !== undefined;
  return (unit || hasTop ? seriesTopTerm(unit) : TOP_CONCENTRATION).word;
}

export interface SeriesCountView {
  value: string;
  inherited: string;
  counted: number | undefined;
  isUnreadable: boolean;
}

export interface SeriesRowView {
  topWord: string;
  top: string;
  inheritedTop: string;
  isTopUnreadable: boolean;
  unit: string;
  dilutionFactor: string;
  inheritedDilutionFactor: string;
  counts: Record<CountField, SeriesCountView>;
}

export function seriesRowView(run: DilutionRun, board: SolvedBoard): SeriesRowView {
  const { series } = run;
  const isTopNamed = readSeriesPart(board, series.top).isName;
  const typedTop = typedAmount(series.top, series.unit);
  const counted = plateCounts(run);
  const inheritedText = (field: SeriesField) =>
    inheritedSeriesValue(board.kinds, series, field)?.value.trim() ?? '';
  const countView = (field: CountField): SeriesCountView => {
    const value = series[field] ?? '';
    return {
      value,
      inherited: inheritedText(field),
      counted: counted[field],
      isUnreadable: !!value.trim() && !isTypedCount(run, field),
    };
  };
  return {
    topWord: seriesTopWord(series, board),
    top: readReference(series.top).name,
    inheritedTop: inheritedText('top'),
    isTopUnreadable: !isTopNamed && isUnreadableAmount(typedTop.value, typedTop.unit),
    unit: seriesUnit(series, board),
    dilutionFactor: readReference(series.dilutionFactor).name,
    inheritedDilutionFactor: inheritedText('dilutionFactor'),
    counts: { points: countView('points'), replicates: countView('replicates') },
  };
}

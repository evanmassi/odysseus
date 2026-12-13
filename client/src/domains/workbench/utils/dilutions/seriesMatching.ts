import { readNumber } from '../formulas/quantities';
import { dilutionFactorOf, typedAmount, type StepSeries } from '../plateMap/plateSeries';
import { setSeriesNumber } from '../plateMap/seriesEdits';
import { ownSeriesValue, withOwnTop } from '../plateMap/seriesValues';

import { dilutionRuns, firstRuns } from './dilutionRuns';
import { SERIES_FIELDS, STARTS_WITH_NUMBER, type SeriesField } from './seriesNumbers';

import type { SolvedBoard } from '../formulas/boardCalculation';
import type { Protocol, ValueItem } from '@odysseus/shared-schemas';

type SavedValue = Extract<ValueItem, { name: string }>;

interface SavedNumber {
  value: string;
  unit: string;
}

const isBlank = (number: SavedNumber) => !number.value.trim();

const namesAValue = (text: string) => !!text.trim() && !STARTS_WITH_NUMBER.test(text);

const seriesNumberIn = (series: StepSeries, field: SeriesField): SavedNumber =>
  field === 'top'
    ? typedAmount(series.top, series.unit)
    : { value: series[field]?.trim() ?? '', unit: '' };

export function isSameNumber(field: SeriesField, a: SavedNumber, b: SavedNumber): boolean {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
  if (field === 'dilutionFactor') return dilutionFactorOf(a.value) === dilutionFactorOf(b.value);
  const isSameValue =
    a.value.trim() === b.value.trim() ||
    (readNumber(a.value) !== undefined && readNumber(a.value) === readNumber(b.value));
  return isSameValue && (field !== 'top' || a.unit === b.unit);
}

const wasEdited = (field: SeriesField, now: SavedNumber, was: SavedNumber | undefined) =>
  was ? !isSameNumber(field, now, was) : !isBlank(now);

const stepSeriesIn = (protocol: Protocol, seriesId: string): StepSeries | undefined => {
  const series = protocol.series[seriesId];
  return series && 'top' in series ? series : undefined;
};

const savedValueIn = (protocol: Protocol, itemId: string): SavedValue | undefined =>
  protocol.values.items.find((item): item is SavedValue => item.id === itemId && 'name' in item);

const valueNumberIn = (item: SavedValue, field: SeriesField): SavedNumber =>
  field === 'top' ? typedAmount(item.value, item.unit) : item;

export function completeOwnTops(draft: Protocol, before: Protocol, board: SolvedBoard): void {
  for (const seriesId of Object.keys(draft.series)) {
    const series = stepSeriesIn(draft, seriesId);
    const was = stepSeriesIn(before, seriesId);
    if (!series || !was || (series.top === was.top && series.unit === was.unit)) continue;
    const change = {
      ...(series.top !== was.top && { top: series.top }),
      ...(series.unit !== was.unit && { unit: series.unit }),
    };
    Object.assign(series, withOwnTop(was, change, board.kinds));
  }
}

export function matchSeriesToValues(draft: Protocol, before: Protocol, board: SolvedBoard): void {
  for (const [owner, { key }] of firstRuns(draft, dilutionRuns(draft))) {
    const series = stepSeriesIn(draft, key);
    if (!series) continue;
    const seriesBefore = stepSeriesIn(before, key);
    for (const field of SERIES_FIELDS) {
      const ownId = ownSeriesValue(board.kinds, owner, series, field)?.id ?? '';
      const own = savedValueIn(draft, ownId);
      if (!own || namesAValue(series[field] ?? '')) continue;
      const inSeries = seriesNumberIn(series, field);
      const inValues = valueNumberIn(own, field);
      if (isSameNumber(field, inSeries, inValues)) continue;
      const ownBefore = savedValueIn(before, ownId);
      const isSeriesEdited = wasEdited(
        field,
        inSeries,
        seriesBefore && seriesNumberIn(seriesBefore, field)
      );
      const isValueEdited = wasEdited(
        field,
        inValues,
        ownBefore && valueNumberIn(ownBefore, field)
      );
      if (isSeriesEdited === isValueEdited && !isBlank(inValues) && !isBlank(inSeries)) continue;
      const isValueKept = isSeriesEdited === isValueEdited ? !isBlank(inValues) : isValueEdited;
      if (isValueKept) {
        setSeriesNumber(draft, key, field, inValues.value.trim());
        if (field === 'top') series.unit = inValues.unit;
      } else {
        own.value = inSeries.value;
        if (field === 'top') own.unit = inSeries.unit;
      }
    }
  }
}

export function startingSeries(
  protocol: Protocol,
  board: SolvedBoard,
  owner: string
): StepSeries | undefined {
  if (firstRuns(protocol, dilutionRuns(protocol)).has(owner)) return undefined;
  const blank: StepSeries = { top: '', unit: '', dilutionFactor: '' };
  const held = SERIES_FIELDS.flatMap(field => {
    const own = ownSeriesValue(board.kinds, owner, blank, field);
    return own?.value.trim() ? [{ field, own }] : [];
  });
  if (!held.length) return undefined;
  const top = held.find(({ field }) => field === 'top')?.own;
  return {
    ...blank,
    ...Object.fromEntries(held.map(({ field, own }) => [field, own.value.trim()])),
    unit: top?.unit ?? '',
  };
}

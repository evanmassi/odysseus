import { MOI_NOTATION } from '../formulas/quantities';
import {
  DILUTION_FACTOR,
  POINTS,
  REPLICATES,
  TOP_AMOUNT,
  TOP_CONCENTRATION,
  TOP_DILUTION,
  type Term,
} from '../terms/termList';
import { findTerm, seriesTopTerm } from '../terms/termLookup';
import { GENERAL } from '../values/valueNames';

import type { StepSeries } from './plateSeries';
import type { SeriesField } from '../dilutions/seriesNumbers';
import type { BoardName, KindIndex } from '../formulas/boardCalculation';

type ValueName = Extract<BoardName, { kind: 'value' }>;

type SeriesTop = Pick<StepSeries, 'top' | 'unit'>;

const FIELD_TERMS: Readonly<Record<SeriesField, readonly Term[]>> = {
  top: [TOP_CONCENTRATION, TOP_DILUTION, TOP_AMOUNT],
  dilutionFactor: [DILUTION_FACTOR],
  points: [POINTS],
  replicates: [REPLICATES],
};

const hasNumber = (entry: ValueName) => !!entry.value.trim();

const isMoi = ({ unit }: { unit: string }) => unit === MOI_NOTATION;

const valuesFor = (kinds: KindIndex, owner: string, field: SeriesField): ValueName[] =>
  FIELD_TERMS[field].flatMap(term => {
    const entry = findTerm(kinds, term, [owner]);
    return entry?.kind === 'value' && entry.origin?.type === 'values' ? [entry] : [];
  });

const likeUnit = (entries: readonly ValueName[], unit: string): ValueName | undefined =>
  unit ? entries.find(entry => seriesTopTerm(entry.unit) === seriesTopTerm(unit)) : undefined;

export function ownSeriesValue(
  kinds: KindIndex,
  owner: string,
  series: SeriesTop,
  field: SeriesField
): ValueName | undefined {
  const entries = valuesFor(kinds, owner, field);
  return likeUnit(entries, series.unit) ?? entries.find(hasNumber) ?? entries[0];
}

export function inheritedSeriesValue(
  kinds: KindIndex,
  series: SeriesTop,
  field: SeriesField
): ValueName | undefined {
  const entries = valuesFor(kinds, GENERAL, field).filter(hasNumber);
  if (field !== 'top') return entries[0];
  const fitting = entries.filter(entry => isMoi(entry) === isMoi(series));
  return likeUnit(fitting, series.unit) ?? (fitting.length === 1 ? fitting[0] : undefined);
}

export function withOwnTop(
  series: SeriesTop,
  change: Partial<SeriesTop>,
  kinds: KindIndex
): SeriesTop {
  const changed = { top: series.top, unit: series.unit, ...change };
  const inherited = series.top.trim() ? undefined : inheritedSeriesValue(kinds, series, 'top');
  if (!inherited || isMoi(changed)) return changed;
  if (changed.top.trim()) return { top: changed.top, unit: change.unit ?? inherited.unit };
  return change.unit === undefined ? changed : { top: inherited.value, unit: change.unit };
}

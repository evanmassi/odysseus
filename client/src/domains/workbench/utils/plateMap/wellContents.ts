import {
  isFilledEntry,
  lineValueOf,
  type PlateLine,
  type PlateMap,
  type Protocol,
  type ProtocolControl,
} from '@odysseus/shared-schemas';

import {
  dimensionKey,
  displayValue,
  quantityOf,
  readableAmount,
  type Quantity,
} from '../formulas/quantities';
import { readTypedAmount } from '../units/textAmounts';

import { cachedPerObject } from './cachedPerObject';
import { plainAmountProgress } from './plainAmounts';
import { controlAt } from './plateControls';
import { wellAmount } from './plateSeries';

import type { SolvedBoard } from '../formulas/boardCalculation';

export interface WellLine {
  label: string;
  amount: string;
  readable: string;
}

export interface WellColor {
  color: string;
  tint: number;
}

const PLAIN_TINT = 34;
const STRONGEST_TINT = 58;
const TINT_FADE = 46;

export const WELL_EDGE_TINT = 70;

export const seriesTint = (progress: number): number =>
  Math.round(STRONGEST_TINT - progress * TINT_FADE);

export const tinted = (color: string, percent: number): string =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`;

export function wellLine(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): WellLine | undefined {
  const entry = card.samples[key]?.[line.id];
  const point = wellAmount(card, seriesById, key, line, board);
  if (!isFilledEntry(entry) || !point) return undefined;
  const { amount, unit } = point;
  return {
    label: lineValueOf(line, entry)?.text.trim() ?? '',
    amount: amount ? displayValue(amount, unit) : '',
    readable: amount ? readableAmount(amount, unit) : '',
  };
}

export const controlWellLine = (control: ProtocolControl): WellLine => ({
  label: control.name,
  amount: '',
  readable: '',
});

export const wellLineText = ({ label, readable }: WellLine) =>
  [label, readable].filter(Boolean).join(' · ');

export const wellDetails = (
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  board: SolvedBoard
) =>
  card.lines.flatMap(line => {
    const shown = wellLine(card, seriesById, key, line, board);
    const text = shown && wellLineText(shown);
    return text ? [text] : [];
  });

const lastStepsOf = cachedPerObject((card: PlateMap): ReadonlyMap<string, number> => {
  const lastSteps = new Map<string, number>();
  for (const lines of Object.values(card.samples)) {
    for (const [lineId, entry] of Object.entries(lines)) {
      if (entry.seriesId === undefined) continue;
      const runKey = `${lineId}|${entry.seriesId}`;
      lastSteps.set(runKey, Math.max(lastSteps.get(runKey) ?? 0, entry.seriesPoint ?? 0));
    }
  }
  return lastSteps;
});

const typedValueSize = (text: string): Quantity | undefined => {
  const typed = readTypedAmount(text);
  return typed ? quantityOf(typed.value, typed.unit) : quantityOf(text, '');
};

function progressBySize(typedValues: readonly string[]): Array<number | undefined> | undefined {
  const sizes = typedValues.map(typedValueSize);
  const measures = new Set(sizes.map(size => size && dimensionKey(size.dimension)));
  if (measures.size !== 1 || measures.has(undefined)) return undefined;
  const largestFirst = [...new Set(sizes.map(size => size?.magnitude ?? 0))].sort((a, b) => b - a);
  const weakest = largestFirst.length - 1;
  return sizes.map(size =>
    weakest > 0 ? largestFirst.indexOf(size?.magnitude ?? 0) / weakest : undefined
  );
}

function seriesProgress(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine
): number | undefined {
  const entry = card.samples[key]?.[line.id];
  if (entry?.seriesId === undefined) return undefined;
  const point = entry.seriesPoint ?? 0;
  const series = seriesById[entry.seriesId];
  const bySize = series && 'typedValues' in series ? progressBySize(series.typedValues) : undefined;
  if (bySize) return bySize[point];
  const lastStep = lastStepsOf(card).get(`${line.id}|${entry.seriesId}`) ?? 0;
  return lastStep > 0 ? point / lastStep : undefined;
}

export const amountProgress = (
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine
): number | undefined =>
  seriesProgress(card, seriesById, key, line) ?? plainAmountProgress(card, key, line);

export function dilutionRanges(
  card: PlateMap,
  seriesById: Protocol['series'],
  line: PlateLine,
  keys: Iterable<string>,
  board: SolvedBoard
): Array<{ seriesId: string; amounts: string }> {
  const runs = new Map<string, string[]>();
  for (const key of keys) {
    const seriesId = card.samples[key]?.[line.id]?.seriesId;
    if (seriesId === undefined) continue;
    const run = runs.get(seriesId) ?? [];
    run.push(key);
    runs.set(seriesId, run);
  }
  const strengthOf = (key: string) => seriesProgress(card, seriesById, key, line) ?? 0;
  const readableAt = (key: string) => wellLine(card, seriesById, key, line, board)?.readable;
  return [...runs].flatMap(([seriesId, runKeys]) => {
    const strongestFirst = [...runKeys].sort((a, b) => strengthOf(a) - strengthOf(b));
    const first = readableAt(strongestFirst[0]);
    const last = readableAt(strongestFirst[strongestFirst.length - 1]);
    if (!first || !last) return [];
    return [{ seriesId, amounts: first === last ? first : `${first} → ${last}` }];
  });
}

export function printedLineAt(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  colorLines: readonly PlateLine[],
  board: SolvedBoard
): WellLine | undefined {
  const shown = colorLinesAt(card, key, colorLines).flatMap(line => {
    const printed = wellLine(card, seriesById, key, line, board);
    return printed ? [printed] : [];
  });
  const [first] = shown;
  const isOneDose = !!first?.readable && shown.every(line => line.readable === first.readable);
  if (isOneDose) return { ...first, label: '' };
  return shown.length === 1 ? first : undefined;
}

export const colorLinesAt = (
  card: PlateMap,
  key: string,
  colorLines: readonly PlateLine[]
): PlateLine[] => colorLines.filter(line => isFilledEntry(card.samples[key]?.[line.id]));

function wellColor(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  colorLine: PlateLine
): WellColor | undefined {
  const color = lineValueOf(colorLine, card.samples[key]?.[colorLine.id])?.color;
  if (!color) return undefined;
  const progress = amountProgress(card, seriesById, key, colorLine);
  return {
    color,
    tint: progress === undefined ? PLAIN_TINT : seriesTint(progress),
  };
}

export function wellColors(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  colorLines: readonly PlateLine[],
  controls: readonly ProtocolControl[]
): Array<WellColor | undefined> {
  const control = controlAt(controls, card, key);
  if (control) return [{ color: control.color, tint: PLAIN_TINT }];
  const plateOrder = (line: PlateLine) => card.lines.indexOf(line);
  return colorLinesAt(card, key, colorLines)
    .sort((a, b) => plateOrder(a) - plateOrder(b))
    .map(line => wellColor(card, seriesById, key, line));
}

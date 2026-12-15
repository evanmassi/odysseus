import {
  isFilledEntry,
  lineValueOf,
  type PlateLine,
  type PlateMap,
  type Protocol,
  type ProtocolControl,
} from '@odysseus/shared-schemas';

import { displayValue, readableAmount } from '../formulas/quantities';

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

function seriesProgress(card: PlateMap, key: string, line: PlateLine): number | undefined {
  const entry = card.samples[key]?.[line.id];
  if (entry?.seriesId === undefined) return undefined;
  const lastStep = Math.max(
    ...Object.values(card.samples)
      .map(lines => lines[line.id])
      .filter(other => other?.seriesId === entry.seriesId)
      .map(other => other.seriesPoint ?? 0)
  );
  return lastStep > 0 ? (entry.seriesPoint ?? 0) / lastStep : undefined;
}

export const amountProgress = (card: PlateMap, key: string, line: PlateLine): number | undefined =>
  seriesProgress(card, key, line) ?? plainAmountProgress(card, key, line);

export const colorLinesAt = (
  card: PlateMap,
  key: string,
  colorLines: readonly PlateLine[]
): PlateLine[] => colorLines.filter(line => isFilledEntry(card.samples[key]?.[line.id]));

function wellColor(card: PlateMap, key: string, colorLine: PlateLine): WellColor | undefined {
  const color = lineValueOf(colorLine, card.samples[key]?.[colorLine.id])?.color;
  if (!color) return undefined;
  const progress = amountProgress(card, key, colorLine);
  return {
    color,
    tint: progress === undefined ? PLAIN_TINT : seriesTint(progress),
  };
}

export function wellColors(
  card: PlateMap,
  key: string,
  colorLines: readonly PlateLine[],
  controls: readonly ProtocolControl[]
): Array<WellColor | undefined> {
  const control = controlAt(controls, card, key);
  if (control) return [{ color: control.color, tint: PLAIN_TINT }];
  return colorLinesAt(card, key, colorLines).map(line => wellColor(card, key, line));
}

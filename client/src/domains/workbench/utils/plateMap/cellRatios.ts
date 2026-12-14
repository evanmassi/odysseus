import {
  UNIT_REGISTRY,
  lineValueOf,
  type PlateLine,
  type PlateMap,
  type Protocol,
} from '@odysseus/shared-schemas';

import { STARTS_WITH_NUMBER } from '../dilutions/seriesNumbers';
import {
  formatCount,
  MOI_NOTATION,
  PAIR_NOTATION,
  readNumber,
  readPair,
  withoutFloatNoise,
} from '../formulas/quantities';
import { readTypedAmount } from '../units/textAmounts';

import { wellAmount } from './plateSeries';

import type { SolvedBoard } from '../formulas/boardCalculation';

export const isCellCountUnit = (unit: string): boolean =>
  UNIT_REGISTRY.some(entry => entry.id === unit && entry.kind === 'cell-count');

export const readsSeriesFromBoard = (seriesById: Protocol['series']): boolean =>
  Object.values(seriesById).some(
    series =>
      'top' in series &&
      [series.top, series.dilutionFactor].some(text => !STARTS_WITH_NUMBER.test(text))
  );

function typedCount(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): number | undefined {
  const point = wellAmount(card, seriesById, key, line, board);
  if (!point) return undefined;
  const typed = point.unit
    ? { value: point.amount, unit: point.unit }
    : readTypedAmount(point.amount);
  return typed && isCellCountUnit(typed.unit)
    ? (point.unrounded ?? readNumber(typed.value))
    : undefined;
}

export const countedLinesAt = (
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): PlateLine[] =>
  card.lines.filter(
    other => other.id !== line.id && typedCount(card, seriesById, key, other, board) !== undefined
  );

export function ratioPartner(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): PlateLine | undefined {
  const chosen = card.lines.find(other => other.id === line.ratioTo && other.id !== line.id);
  if (chosen) return chosen;
  const counted = countedLinesAt(card, seriesById, key, line, board);
  return counted.length === 1 ? counted[0] : undefined;
}

export const isRatioAt = (
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): boolean => wellAmount(card, seriesById, key, line, board)?.unit === PAIR_NOTATION;

const isMoiAt = (
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): boolean => wellAmount(card, seriesById, key, line, board)?.unit === MOI_NOTATION;

function partnerCells(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): number | undefined {
  const partner = ratioPartner(card, seriesById, key, line, board);
  return partner && cellCount(card, seriesById, key, partner, board);
}

export function cellCount(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  line: PlateLine,
  board: SolvedBoard
): number | undefined {
  const point = wellAmount(card, seriesById, key, line, board);
  if (point?.unit !== PAIR_NOTATION) return typedCount(card, seriesById, key, line, board);
  const ratio = point.unrounded ?? readPair(point.amount);
  const partner = ratioPartner(card, seriesById, key, line, board);
  const partnerCount = partner && typedCount(card, seriesById, key, partner, board);
  return ratio !== undefined && partnerCount !== undefined
    ? withoutFloatNoise(ratio * partnerCount)
    : undefined;
}

export type PartnerCells = { cells: number } | { problem: string };

const PICK_RATIO_CELLS = 'Pick the cells this ratio is for, in the well editor.';
const NEEDS_TARGET_CELLS =
  'Needs the target cells/well: add the target cells to the same wells, with a cell number.';
const TARGET_CELLS_DIFFER =
  'Target cells/well differ between these wells, so one dilution cannot make this ratio in all of them.';

export function seriesPartnerCells(
  { plateMaps, series }: Pick<Protocol, 'plateMaps' | 'series'>,
  seriesId: string,
  board: SolvedBoard
): PartnerCells {
  const counts = new Set<number>();
  let isAmongSeveral = false;
  for (const card of plateMaps) {
    for (const [key, lines] of Object.entries(card.samples)) {
      for (const line of card.lines) {
        if (lines[line.id]?.seriesId !== seriesId) continue;
        const count = partnerCells(card, series, key, line, board);
        if (count !== undefined) counts.add(count);
        else if (countedLinesAt(card, series, key, line, board).length > 1) isAmongSeveral = true;
      }
    }
  }
  if (counts.size > 1) return { problem: TARGET_CELLS_DIFFER };
  const [cells] = counts;
  if (cells !== undefined) return { cells };
  return { problem: isAmongSeveral ? PICK_RATIO_CELLS : NEEDS_TARGET_CELLS };
}

export function partnerName(card: PlateMap, key: string, partner: PlateLine): string {
  const text = lineValueOf(partner, card.samples[key]?.[partner.id])?.text.trim();
  return [text, partner.name.trim()].find(Boolean) ?? 'the other cells';
}

interface RatioChoice {
  lineId: string;
  label: string;
}

export interface RatioRow {
  isMoi: boolean;
  choices: RatioChoice[];
  chosenId: string;
  autoLabel: string | undefined;
  workedOut: string;
}

export function ratioRow(
  card: PlateMap,
  seriesById: Protocol['series'],
  keys: readonly string[],
  line: PlateLine,
  board: SolvedBoard
): RatioRow | undefined {
  const [firstKey] = keys;
  const isMoi = keys.some(key => isMoiAt(card, seriesById, key, line, board));
  if (!firstKey || !(isMoi || keys.some(key => isRatioAt(card, seriesById, key, line, board))))
    return undefined;
  const auto = ratioPartner(card, seriesById, firstKey, { ...line, ratioTo: undefined }, board);
  const counts = keys.map(key =>
    (isMoi ? partnerCells : cellCount)(card, seriesById, key, line, board)
  );
  const known = [...new Set(counts.filter(count => count !== undefined))];
  const workedOut =
    known.length === 1 && counts.every(count => count !== undefined)
      ? `= ${formatCount(known[0])} cells`
      : known.length
        ? 'cells differ by well'
        : '';
  return {
    isMoi,
    choices: card.lines
      .filter(other => other.id !== line.id && keys.some(key => card.samples[key]?.[other.id]))
      .map(other => ({ lineId: other.id, label: partnerName(card, firstKey, other) })),
    chosenId: card.lines.some(other => other.id === line.ratioTo) ? (line.ratioTo ?? '') : '',
    autoLabel: auto && partnerName(card, firstKey, auto),
    workedOut,
  };
}

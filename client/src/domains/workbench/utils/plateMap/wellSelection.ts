import {
  type LineValue,
  type PlateLine,
  type PlateMap,
  type Protocol,
  type SampleEntry,
} from '@odysseus/shared-schemas';

import { valueOnLine } from './wellEdits';

import type { PlateMapSheet } from './plateMapTabs';

export interface GridPoint {
  row: number;
  col: number;
}

interface CopiedWell {
  rowOffset: number;
  colOffset: number;
  lines: Record<string, SampleEntry>;
  stainId: string | undefined;
  controlId: string | undefined;
}

export interface CopiedWells {
  wells: CopiedWell[];
  lines: PlateLine[];
}

interface PasteTarget {
  key: string;
  lines: Record<string, SampleEntry>;
  stainId: string | undefined;
  controlId: string | undefined;
}

const between = (value: number, a: number, b: number) =>
  value >= Math.min(a, b) && value <= Math.max(a, b);

export const keysInRect = (sheet: PlateMapSheet, from: GridPoint, to: GridPoint): string[] =>
  sheet.positions
    .filter(
      position => between(position.row, from.row, to.row) && between(position.col, from.col, to.col)
    )
    .map(position => position.key);

export function keysOnSheet(sheet: PlateMapSheet, keys: ReadonlySet<string>): ReadonlySet<string> {
  const onSheet = new Set(sheet.positions.map(position => position.key));
  const kept = [...keys].filter(key => onSheet.has(key));
  return kept.length === keys.size ? keys : new Set(kept);
}

const lastColIn = (sheet: PlateMapSheet, row: number) =>
  Math.max(
    ...sheet.positions.filter(position => position.row === row).map(position => position.col)
  );

export function movedPoint(
  sheet: PlateMapSheet,
  from: GridPoint,
  rowStep: number,
  colStep: number,
  isExtending: boolean
): GridPoint {
  const row = Math.max(0, Math.min(sheet.rows - 1, from.row + rowStep));
  const lastCol = lastColIn(sheet, row);
  const col = Math.max(0, Math.min(lastCol, from.col + colStep));
  const nextRow = row + colStep;
  const isPastRowEnd =
    colStep !== 0 && col !== from.col + colStep && nextRow >= 0 && nextRow < sheet.rows;
  if (sheet.isPlate || isExtending || !isPastRowEnd) return { row, col };
  return { row: nextRow, col: colStep > 0 ? 0 : lastColIn(sheet, nextRow) };
}

export function selectionName(sheet: PlateMapSheet, keys: ReadonlySet<string>): string {
  const positions = sheet.positions.filter(position => keys.has(position.key));
  if (!sheet.isPlate || !positions.length) return '';
  const rows = positions.map(position => position.row);
  const cols = positions.map(position => position.col);
  const top = Math.min(...rows);
  const left = Math.min(...cols);
  const bottom = Math.max(...rows);
  const right = Math.max(...cols);
  const labelAt = (row: number, col: number) =>
    sheet.positions.find(position => position.row === row && position.col === col)?.label ?? '';
  if (positions.length === 1) return labelAt(top, left);
  const isRectangle = (bottom - top + 1) * (right - left + 1) === positions.length;
  return isRectangle ? `${labelAt(top, left)}–${labelAt(bottom, right)}` : '';
}

export function cornerOf(sheet: PlateMapSheet, keys: ReadonlySet<string>): GridPoint {
  const positions = sheet.positions.filter(position => keys.has(position.key));
  return {
    row: Math.min(...positions.map(position => position.row)),
    col: Math.min(...positions.map(position => position.col)),
  };
}

export function copyWells(
  card: PlateMap,
  sheet: PlateMapSheet,
  keys: ReadonlySet<string>
): CopiedWells {
  const corner = cornerOf(sheet, keys);
  const wells = sheet.positions
    .filter(position => keys.has(position.key))
    .map(position => ({
      rowOffset: position.row - corner.row,
      colOffset: position.col - corner.col,
      lines: structuredClone(card.samples[position.key] ?? {}),
      stainId: card.stain[position.key],
      controlId: card.control[position.key],
    }));
  const copiedLineIds = new Set(wells.flatMap(well => Object.keys(well.lines)));
  return { wells, lines: structuredClone(card.lines.filter(line => copiedLineIds.has(line.id))) };
}

export function pasteTargets(
  sheet: PlateMapSheet,
  copied: readonly CopiedWell[],
  keys: ReadonlySet<string>
): PasteTarget[] {
  const corner = cornerOf(sheet, keys);
  return copied.flatMap(({ rowOffset, colOffset, lines, stainId, controlId }) => {
    const target = sheet.positions.find(
      position => position.row === corner.row + rowOffset && position.col === corner.col + colOffset
    );
    return target ? [{ key: target.key, lines, stainId, controlId }] : [];
  });
}

function pastedLine(card: PlateMap, copied: PlateLine): PlateLine {
  const line = card.lines.find(candidate => candidate.id === copied.id);
  if (line) return line;
  const restored = { ...structuredClone(copied), values: [] };
  card.lines.push(restored);
  return restored;
}

const pastedValue = (line: PlateLine, copied: LineValue): LineValue =>
  line.values.find(value => value.id === copied.id) ?? valueOnLine(line, copied);

function withExistingSeries(entry: SampleEntry, seriesById: Protocol['series']): SampleEntry {
  if (entry.seriesId === undefined || seriesById[entry.seriesId]) return { ...entry };
  const { seriesId: _seriesId, seriesPoint: _seriesPoint, ...withoutSeries } = entry;
  return withoutSeries;
}

export function pasteWells(
  card: PlateMap,
  protocol: Pick<Protocol, 'series' | 'controls'>,
  copiedLines: readonly PlateLine[],
  targets: readonly PasteTarget[]
): void {
  for (const target of targets) {
    const lines: Record<string, SampleEntry> = {};
    for (const [lineId, copiedEntry] of Object.entries(target.lines)) {
      const copied = copiedLines.find(line => line.id === lineId);
      if (!copied) continue;
      const line = pastedLine(card, copied);
      const entry = withExistingSeries(copiedEntry, protocol.series);
      const value = copied.values.find(candidate => candidate.id === entry.valueId);
      lines[lineId] = value ? { ...entry, valueId: pastedValue(line, value).id } : entry;
    }
    card.samples[target.key] = lines;
    const control = protocol.controls.find(candidate => candidate.id === target.controlId);
    if (control) card.control[target.key] = control.id;
    else delete card.control[target.key];
  }
}

export function shiftedTargets(
  sheet: PlateMapSheet,
  fromKeys: ReadonlySet<string>,
  toKeys: ReadonlySet<string>
): string[] | undefined {
  const from = cornerOf(sheet, fromKeys);
  const to = cornerOf(sheet, toKeys);
  const landing = sheet.positions
    .filter(position => fromKeys.has(position.key))
    .map(
      position =>
        sheet.positions.find(
          candidate =>
            candidate.row === to.row + position.row - from.row &&
            candidate.col === to.col + position.col - from.col
        )?.key
    );
  return landing.every((key): key is string => key !== undefined) ? landing : undefined;
}

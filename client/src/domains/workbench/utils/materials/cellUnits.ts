import { lineValueOf, type LineValue, type Protocol } from '@odysseus/shared-schemas';

import { readNumber } from '../formulas/quantities';

import { CELL_TYPES } from './materialCatalog';
import { namedTarget } from './plateLinks';

const CELLS = 'cells';

export function isCellsValue(protocol: Pick<Protocol, 'materials'>, value: LineValue): boolean {
  const type = namedTarget(protocol, value, value.text)?.material.type;
  return type !== undefined && CELL_TYPES.includes(type);
}

export function countBareNumbersAsCells(draft: Protocol, before?: Protocol): void {
  const isCellsByValue = new Map<LineValue, boolean>();
  const isCells = (value: LineValue) => {
    const known = isCellsByValue.get(value);
    if (known !== undefined) return known;
    const found = isCellsValue(draft, value);
    isCellsByValue.set(value, found);
    return found;
  };
  for (const plateMap of draft.plateMaps) {
    const samplesBefore = before?.plateMaps.find(({ id }) => id === plateMap.id)?.samples;
    const linesById = new Map(plateMap.lines.map(line => [line.id, line]));
    for (const [key, lines] of Object.entries(plateMap.samples)) {
      for (const [lineId, entry] of Object.entries(lines)) {
        const isPlain = !entry.unit && entry.seriesId === undefined;
        if (!isPlain || !entry.amount) continue;
        const entryBefore = samplesBefore?.[key]?.[lineId];
        // PITFALL: "10" may be on its way to "10:1", so a number just typed waits until its box is left or something else changes.
        const isJustTyped =
          !!before && (entryBefore?.amount !== entry.amount || !!entryBefore?.unit);
        if (isJustTyped || readNumber(entry.amount) === undefined) continue;
        const line = linesById.get(lineId);
        const value = line && lineValueOf(line, entry);
        if (value && isCells(value)) entry.unit = CELLS;
      }
    }
  }
}

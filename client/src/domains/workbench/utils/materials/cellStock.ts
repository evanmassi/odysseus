import { UNIT_REGISTRY, type MaterialInstance, type MaterialItem } from '@odysseus/shared-schemas';

import {
  LIVE_CELL_CONCENTRATION,
  STOCK_CONCENTRATION,
  TOTAL_CELL_CONCENTRATION,
  VIABILITY,
  type Term,
} from '../terms/termList';
import { findTerm } from '../terms/termLookup';

import type { BoardName, CalculationGap, KindIndex } from '../formulas/boardCalculation';

export const CELLS_PER_ML = 'cells/mL';

export const isCellConcentration = (unit: string): boolean =>
  UNIT_REGISTRY.some(entry => entry.id === unit && entry.kind === 'count-conc');

export const isFilled = (entry: BoardName | undefined): entry is BoardName =>
  !!entry && (entry.kind !== 'value' || !!entry.value.trim());

export const missingCount = (count: Term, ...others: Term[]): CalculationGap => ({
  problem: `Needs a live count: ${count.word}, or ${others.map(term => term.word).join(' and ')}`,
});

export const MISSING_CELL_STOCK = missingCount(
  LIVE_CELL_CONCENTRATION,
  TOTAL_CELL_CONCENTRATION,
  VIABILITY
);

export function cellStock(
  kinds: KindIndex,
  { material, instance }: { material: MaterialItem; instance: MaterialInstance | undefined }
): BoardName | undefined {
  const owners = [(instance ?? material).id];
  const live = findTerm(kinds, LIVE_CELL_CONCENTRATION, owners);
  if (isFilled(live)) return live;
  const stock = instance ? undefined : findTerm(kinds, STOCK_CONCENTRATION, owners);
  return stock?.kind === 'value' && isFilled(stock) && isCellConcentration(stock.unit)
    ? stock
    : undefined;
}

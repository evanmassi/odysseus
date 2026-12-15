import { dimensionKey, quantityOf, readableAmount, type Quantity } from '../formulas/quantities';

import { cachedPerObject } from './cachedPerObject';

import type { PlateLine, PlateMap } from '@odysseus/shared-schemas';

interface PlainAmount {
  text: string;
  quantity: Quantity | undefined;
  keys: string[];
}

interface AmountsOfName {
  amounts: readonly PlainAmount[];
  progressByKey: ReadonlyMap<string, number>;
}

const NO_AMOUNTS: AmountsOfName = { amounts: [], progressByKey: new Map() };

const holderKey = (lineId: string, valueId: string) => `${lineId}|${valueId}`;

export const smallestFirst = (
  a: { quantity: Quantity | undefined },
  b: { quantity: Quantity | undefined }
): number => (a.quantity?.magnitude ?? Infinity) - (b.quantity?.magnitude ?? Infinity) || 0;

function progressFrom(amounts: readonly PlainAmount[]): ReadonlyMap<string, number> {
  const measures = new Set(
    amounts.map(({ quantity }) => quantity && dimensionKey(quantity.dimension))
  );
  const isComparable = measures.size === 1 && !measures.has(undefined);
  if (amounts.length < 2 || !isComparable) return new Map();
  const strongest = amounts.length - 1;
  return new Map(
    amounts.flatMap(({ keys }, index) =>
      keys.map(key => [key, (strongest - index) / strongest] as const)
    )
  );
}

const amountsOnPlate = cachedPerObject((card: PlateMap): ReadonlyMap<string, AmountsOfName> => {
  const byHolder = new Map<string, Map<string, PlainAmount>>();
  for (const [key, lines] of Object.entries(card.samples)) {
    for (const [lineId, entry] of Object.entries(lines)) {
      const amount = entry.amount?.trim();
      if (!amount || entry.seriesId !== undefined) continue;
      const unit = entry.unit ?? '';
      const holder = holderKey(lineId, entry.valueId ?? '');
      const byText = byHolder.get(holder) ?? new Map<string, PlainAmount>();
      byHolder.set(holder, byText);
      const text = readableAmount(amount, unit);
      const found = byText.get(text) ?? { text, quantity: quantityOf(amount, unit), keys: [] };
      byText.set(text, found);
      found.keys.push(key);
    }
  }
  return new Map(
    [...byHolder].map(([holder, byText]) => {
      const amounts = [...byText.values()].sort(smallestFirst);
      return [holder, { amounts, progressByKey: progressFrom(amounts) }];
    })
  );
});

export const plainAmountsOf = (
  card: PlateMap,
  lineId: string,
  valueId: string | undefined
): readonly PlainAmount[] =>
  (amountsOnPlate(card).get(holderKey(lineId, valueId ?? '')) ?? NO_AMOUNTS).amounts;

export function plainAmountProgress(
  card: PlateMap,
  key: string,
  line: PlateLine
): number | undefined {
  const valueId = card.samples[key]?.[line.id]?.valueId;
  if (!valueId) return undefined;
  return (amountsOnPlate(card).get(holderKey(line.id, valueId)) ?? NO_AMOUNTS).progressByKey.get(
    key
  );
}

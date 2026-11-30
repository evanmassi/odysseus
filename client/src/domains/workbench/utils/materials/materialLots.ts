import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { INTERNAL_ID_FIELD, SOURCE_ID_FIELD } from './materialCatalog';

import type { LabMemory, RememberedLot } from './materialMemory';
import type { MaterialItem } from '@odysseus/shared-schemas';

type Values = Readonly<Record<string, string>>;

export const LOT_FIELD = 'lot';

export const LOT_KEYS: readonly string[] = [LOT_FIELD, INTERNAL_ID_FIELD, SOURCE_ID_FIELD];

const keyIn = (values: Values, key: string) => normalizeMaterialKey(values[key] ?? '');

export const hasLotKey = (values: Values): boolean => LOT_KEYS.some(key => keyIn(values, key));

export const isSameLot = (a: Values, b: Values): boolean =>
  LOT_KEYS.some(key => {
    const own = keyIn(a, key);
    return !!own && own === keyIn(b, key);
  });

export const rememberedLotsOf = (
  memory: Pick<LabMemory, 'lots'>,
  item: Pick<MaterialItem, 'name'>
): readonly RememberedLot[] => memory.lots[normalizeMaterialKey(item.name)] ?? [];

export const rememberedLotWith = (
  lots: readonly RememberedLot[],
  key: string,
  value: string
): RememberedLot | undefined => {
  const wanted = normalizeMaterialKey(value);
  return wanted ? lots.find(lot => keyIn(lot.values, key) === wanted) : undefined;
};

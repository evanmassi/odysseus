import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { LISTED_MATERIAL_NAMES, VENDOR_NAMES } from './materialGuesser';

import type { Protocol } from '@odysseus/shared-schemas';

const SUGGESTION_LIMIT = 8;
const BUILT_IN_SUGGESTIONS: Readonly<Record<string, readonly string[]>> = {
  vendor: VENDOR_NAMES,
  manufacturer: VENDOR_NAMES,
};

export function fieldSuggestions(
  protocol: Pick<Protocol, 'materials'>,
  key: string,
  typed: string,
  exceptItemId: string
): string[] {
  const counts = new Map<string, number>();
  for (const item of protocol.materials.items) {
    const value = (item.values[key] ?? '').trim();
    if (value && item.id !== exceptItemId) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const query = typed.trim().toLowerCase();
  const used = [...counts].sort((x, y) => y[1] - x[1]).map(([value]) => value);
  const pool = [...new Set([...used, ...(BUILT_IN_SUGGESTIONS[key] ?? [])])].filter(
    value => value.toLowerCase() !== query
  );
  const starting = pool.filter(value => value.toLowerCase().startsWith(query));
  const containing = pool.filter(
    value => !starting.includes(value) && value.toLowerCase().includes(query)
  );
  return [...starting, ...containing].slice(0, SUGGESTION_LIMIT);
}

const NAME_SUGGESTION_LIMIT = 6;
const SHORTEST_NAME_QUERY = 2;

const LISTED_NAME_KEYS = LISTED_MATERIAL_NAMES.map(name => ({
  name,
  key: normalizeMaterialKey(name),
}));

export function knownNameSuggestions(typed: string, yourNames: readonly string[]): string[] {
  const query = normalizeMaterialKey(typed);
  if (query.length < SHORTEST_NAME_QUERY) return [];
  const pool = [
    ...yourNames.map(name => ({ name, key: normalizeMaterialKey(name) })),
    ...LISTED_NAME_KEYS,
  ].filter(
    (entry, at, all) =>
      entry.key !== query && all.findIndex(other => other.key === entry.key) === at
  );
  const starting = pool.filter(entry => entry.key.startsWith(query));
  const containing = pool.filter(
    entry => !entry.key.startsWith(query) && entry.key.includes(query)
  );
  return [...starting, ...containing].slice(0, NAME_SUGGESTION_LIMIT).map(entry => entry.name);
}

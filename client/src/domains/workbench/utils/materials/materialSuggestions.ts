import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { LISTED_MATERIAL_NAMES, VENDOR_NAMES } from './materialGuesser';

import type { Protocol } from '@odysseus/shared-schemas';

const SUGGESTION_LIMIT = 8;
const BUILT_IN_SUGGESTIONS: Readonly<Record<string, readonly string[]>> = {
  source: VENDOR_NAMES,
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
  source: 'list' as const,
}));

export interface NameSuggestion {
  name: string;
  text: string;
  source: 'spelling' | 'yours' | 'list';
}

const SHORTEST_TYPO_WORD = 5;
const LISTED_KEYS = new Set(LISTED_NAME_KEYS.map(entry => entry.key));

function isWithinEdits(typed: string, listed: string, allowed: number): boolean {
  if (Math.abs(typed.length - listed.length) > allowed) return false;
  let previous = Array.from({ length: listed.length + 1 }, (_, at) => at);
  for (let row = 1; row <= typed.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= listed.length; column += 1) {
      const swap = typed[row - 1] === listed[column - 1] ? 0 : 1;
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + swap
      );
    }
    if (Math.min(...current) > allowed) return false;
    previous = current;
  }
  return previous[listed.length] <= allowed;
}

function typoSuggestions(typed: string): NameSuggestion[] {
  return typed.split(' ').flatMap(word => {
    const key = normalizeMaterialKey(word);
    if (key.length < SHORTEST_TYPO_WORD || LISTED_KEYS.has(key)) return [];
    const allowed = key.length <= 6 ? 1 : 2;
    const listed = LISTED_NAME_KEYS.find(entry => isWithinEdits(key, entry.key, allowed));
    return listed
      ? [{ name: listed.name, text: typed.replace(word, listed.name), source: 'spelling' as const }]
      : [];
  });
}

export function knownNameSuggestions(
  typed: string,
  yourNames: readonly string[]
): NameSuggestion[] {
  const query = normalizeMaterialKey(typed);
  if (query.length < SHORTEST_NAME_QUERY) return [];
  const pool = [
    ...yourNames.map(name => ({ name, key: normalizeMaterialKey(name), source: 'yours' as const })),
    ...LISTED_NAME_KEYS,
  ].filter(
    (entry, at, all) =>
      entry.key !== query && all.findIndex(other => other.key === entry.key) === at
  );
  const starting = pool.filter(entry => entry.key.startsWith(query));
  const containing = pool.filter(
    entry => !entry.key.startsWith(query) && entry.key.includes(query)
  );
  const matches = [...starting, ...containing].map(({ name, source }) => ({
    name,
    text: name,
    source,
  }));
  return [...typoSuggestions(typed.trim()), ...matches].slice(0, NAME_SUGGESTION_LIMIT);
}

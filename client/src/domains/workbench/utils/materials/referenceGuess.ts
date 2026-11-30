import {
  normalizeMaterialKey,
  type ReferenceList,
  type ReferenceMatch,
} from '@odysseus/shared-schemas';

import type { MaterialGuess } from './materialGuesser';

export type ReferenceMatches = ReadonlyMap<string, readonly ReferenceMatch[]>;

const SHORTEST_KEY = 3;
const SHORTEST_NICKNAME = 5;
const GENE_LISTS: ReadonlySet<ReferenceList> = new Set(['hgnc', 'mgi']);
const LOOKS_LIKE_CELL_LINE = /\d|.\p{Lu}|[-./]/u;

const LIST_KINDS: Partial<Record<ReferenceList, { group: string; type: string; label: string }>> = {
  cellosaurus: { group: 'bio', type: 'Cell line', label: 'Cellosaurus' },
  chebi: { group: 'chem', type: 'Chemical', label: 'ChEBI' },
};

export const referenceLookupKeys = (names: readonly string[]): string[] =>
  [...new Set(names.map(normalizeMaterialKey))].filter(key => key.length >= SHORTEST_KEY).sort();

export function groupMatchesByKey(matches: readonly ReferenceMatch[]): ReferenceMatches {
  const byKey = new Map<string, ReferenceMatch[]>();
  for (const match of matches) byKey.set(match.key, [...(byKey.get(match.key) ?? []), match]);
  return byKey;
}

const isOwnName = (match: ReferenceMatch) => normalizeMaterialKey(match.name) === match.key;

const isExactName = (match: ReferenceMatch) =>
  match.key.length >= SHORTEST_NICKNAME || isOwnName(match);

function decidingMatches(name: string, matches: readonly ReferenceMatch[]): ReferenceMatch[] {
  if (matches.some(match => GENE_LISTS.has(match.list) && isOwnName(match))) return [];
  const exact = matches.filter(isExactName);
  return exact.filter(match => match.list !== 'cellosaurus' || LOOKS_LIKE_CELL_LINE.test(name));
}

export function guessFromReferenceLists(
  guess: MaterialGuess,
  matches: ReferenceMatches | undefined
): MaterialGuess {
  const typed = guess.name.trim();
  const found = decidingMatches(typed, matches?.get(normalizeMaterialKey(typed)) ?? []);
  const lists = new Set(found.map(match => match.list));
  const [list] = lists;
  const kind = list && lists.size === 1 ? LIST_KINDS[list] : undefined;
  if (!kind) return guess;
  const isListedAsTyped = found.some(match => match.name === typed);
  return {
    ...guess,
    group: kind.group,
    type: kind.type,
    why: isListedAsTyped
      ? `${typed}: a ${kind.type.toLowerCase()} in ${kind.label}`
      : `${typed}: in ${kind.label} as ${found[0].name}`,
    source: 'reference',
  };
}

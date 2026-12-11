import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { BIO_GROUP, UNSORTED_GROUP, materialTypeOf } from './materialCatalog';
import { type ReferenceList, type ReferenceMatch } from './referenceLists';

import type { MaterialGuess } from './materialGuesser';

export type ReferenceMatches = ReadonlyMap<string, readonly ReferenceMatch[]>;

type GuessKind = Pick<MaterialGuess, 'group' | 'type'>;

interface ListUse {
  group: string;
  type: string;
  label: string;
  idField?: string;
  fits: (kind: GuessKind) => boolean;
  facts: (match: ReferenceMatch) => Record<string, string>;
}

const SHORTEST_KEY = 3;
const SHORTEST_NICKNAME = 5;
const GENE_LISTS: ReadonlySet<ReferenceList> = new Set(['hgnc', 'mgi']);
const LOOKS_LIKE_CELL_LINE = /\d|.\p{Lu}|[-./]/u;
const CHEMICALS_GROUP = 'chem';
const CELL_LINE = 'Cell line';
const MOLAR_MASS_FIELD = 'molecular-weight';
const GRAMS_PER_MOLE = 'g/mol';
const RRID_FIELD = 'rrid';

const asList = (value = '') => value.split('|').join('; ');

const weighsInGramsPerMole = ({ group, type }: GuessKind) =>
  materialTypeOf(group, type).fields.find(field => field.key === MOLAR_MASS_FIELD)?.defaultUnit ===
  GRAMS_PER_MOLE;

const LIST_USES: Partial<Record<ReferenceList, ListUse>> = {
  cellosaurus: {
    group: BIO_GROUP,
    type: CELL_LINE,
    label: 'Cellosaurus',
    idField: RRID_FIELD,
    fits: kind => kind.group === BIO_GROUP && kind.type === CELL_LINE,
    facts: ({ id, facts }) => ({
      species: asList(facts['species']),
      sex: facts['sex'] ?? '',
      disease: asList(facts['diseases']),
      'tissue-of-origin': asList(facts['tissue']),
      [RRID_FIELD]: id,
    }),
  },
  chebi: {
    group: CHEMICALS_GROUP,
    type: 'Chemical',
    label: 'ChEBI',
    fits: kind => kind.group === CHEMICALS_GROUP && weighsInGramsPerMole(kind),
    facts: ({ facts }) => ({
      [MOLAR_MASS_FIELD]: facts['mass'] ?? '',
      formula: facts['formula'] ?? '',
      'cas-number': facts['cas'] ?? '',
    }),
  },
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

const matchesOf = (guess: MaterialGuess, matches: ReferenceMatches | undefined) =>
  matches?.get(normalizeMaterialKey(guess.name.trim())) ?? [];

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
  const found = decidingMatches(typed, matchesOf(guess, matches));
  const lists = new Set(found.map(match => match.list));
  const [list] = lists;
  const use = list && lists.size === 1 ? LIST_USES[list] : undefined;
  if (!use || (guess.group !== UNSORTED_GROUP && guess.group !== use.group)) return guess;
  const isListedAsTyped = found.some(match => match.name === typed);
  return {
    ...guess,
    group: use.group,
    type: use.type,
    why: isListedAsTyped
      ? `${typed}: a ${use.type.toLowerCase()} in ${use.label}`
      : `${typed}: in ${use.label} as ${found[0].name}`,
    source: 'reference',
  };
}

function factEntry(
  list: ReferenceList,
  matches: readonly ReferenceMatch[],
  typedId: string | undefined
) {
  const inList = matches.filter(match => match.list === list);
  if (typedId) return inList.find(match => match.id.toUpperCase() === typedId.toUpperCase());
  const ownNames = inList.filter(isOwnName);
  const candidates = ownNames.length ? ownNames : inList;
  return new Set(candidates.map(match => match.id)).size === 1 ? candidates[0] : undefined;
}

export function withListFacts(
  guess: MaterialGuess,
  matches: ReferenceMatches | undefined
): MaterialGuess {
  const found = matchesOf(guess, matches);
  for (const [list, use] of Object.entries(LIST_USES)) {
    const typedId = use.idField ? guess.values[use.idField] : undefined;
    const entry = use.fits(guess) ? factEntry(list as ReferenceList, found, typedId) : undefined;
    if (!entry) continue;
    const listFacts = Object.fromEntries(
      Object.entries(use.facts(entry)).filter(([, value]) => value.trim())
    );
    if (!Object.keys(listFacts).length) return guess;
    const why =
      guess.source === 'reference' ? guess.why : `${guess.why} · details from ${use.label}`;
    return { ...guess, listFacts, why };
  }
  return guess;
}

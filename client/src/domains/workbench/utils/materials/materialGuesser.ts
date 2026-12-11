import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { BUILT_IN_CATALOG, laserLabel, yourFluor, type Fluor } from '../fluors/fluorCatalog';

import { knownCloneIn, reactsWith, type KnownClone } from './antibodyClones';
import { knownKitAnalytes } from './kitContents';
import { RECIPE_FIELD, UNSORTED_GROUP, fieldKey, materialTypeOf } from './materialCatalog';
import {
  ANTIBODY_STOP_WORDS,
  DECISIVE_KEYWORD_TYPES,
  KEYWORD_RULES,
  OVERRIDING_KEYWORD_TYPES,
  REPOSITORY_ACCESSIONS,
  type KeywordRule,
} from './materialGuessRules';
import {
  guessSupplyShape,
  pickFirst,
  spotsPerWellOf,
  type PickTable,
} from './materialGuessSupplyShape';
import {
  CONJUGATE_LEXICON,
  BRAND_MAKERS,
  CYTOKINE_LEXICON,
  MARKER_COMMON_NAMES,
  MATERIAL_LEXICON,
  TARGET_LEXICON,
  THERAPEUTIC_BRANDS,
  VENDOR_LEXICON,
  type MaterialLexiconGroup,
} from './materialLexicon';
import { guessFromReferenceLists, withListFacts, type ReferenceMatches } from './referenceGuess';

import type { ProtocolFluor } from '@odysseus/shared-schemas';

export interface MaterialAmount {
  value: string;
  unit: string;
}

type MaterialGuessSource = 'list' | 'pattern' | 'reference' | 'none' | 'yours';

export interface MaterialGuess {
  group: string;
  type: string;
  name: string;
  values: Record<string, string>;
  amount?: MaterialAmount;
  why: string;
  source: MaterialGuessSource;
  listFacts?: Record<string, string>;
}

export interface RememberedMaterialType {
  group: string;
  type: string;
  why?: string;
}

export interface MaterialKnowledge {
  knownTypes: ReadonlyMap<string, RememberedMaterialType>;
  fluors: readonly ProtocolFluor[];
  yourNames?: ReadonlyMap<string, string>;
  referenceMatches?: ReferenceMatches;
}

export interface MaterialGuessContext {
  groupHint?: MaterialLexiconGroup;
  typeHint?: string;
  vendor?: string;
  identifier?: string;
  columns?: readonly (readonly [string, string])[];
  chosenKind?: Pick<MaterialGuess, 'group' | 'type'>;
}

interface Token {
  text: string;
  key: string;
}

interface TokenMatch<T> {
  start: number;
  length: number;
  hit: T;
  text: string;
}

interface LexiconHit {
  name: string;
  group: MaterialLexiconGroup;
  type: string;
  values: Readonly<Record<string, string>>;
  isGeneric: boolean;
}

interface KnownFluor {
  name: string;
  laser: string;
  isProtein: boolean;
}

interface TargetHit {
  isCytokine: boolean;
  name?: string;
}

type Fields = Record<string, string | undefined>;

interface GuessOutcome {
  group: string;
  type: string;
  why: string;
  name?: string;
  fields?: Fields;
  baseValues?: Record<string, string>;
  amount?: MaterialAmount;
  source?: MaterialGuessSource;
}

interface WordAnalysis {
  text: string;
  lowerText: string;
  nameText: string;
  singleToken?: string;
  amount?: MaterialAmount;
  tokens: Token[];
  lexiconHits: TokenMatch<LexiconHit>[];
  lexiconHit?: TokenMatch<LexiconHit>;
  fluorHits: TokenMatch<KnownFluor>[];
  fluor?: KnownFluor;
  conjugateHits: TokenMatch<string>[];
  conjugate?: string;
  targetHits: TokenMatch<TargetHit>[];
  target?: TokenMatch<TargetHit>;
  hasAnti: boolean;
  keyword?: KeywordRule;
  phosphoSites?: string;
}

interface AntibodyLabel {
  hostSpecies?: string;
  conjugateName?: string;
}

const LIST_SEPARATOR = '|';
const ALIAS_SEPARATOR = '=';
const splitList = (list: string): string[] => list.split(LIST_SEPARATOR);
const splitAliases = (chain: string): string[] => chain.split(ALIAS_SEPARATOR);

function indexLexicon(): ReadonlyMap<string, LexiconHit> {
  const index = new Map<string, LexiconHit>();
  for (const { group, type, values, names, isGeneric = false } of MATERIAL_LEXICON) {
    for (const name of splitList(names)) {
      const key = normalizeMaterialKey(name);
      if (key && !index.has(key)) index.set(key, { name, group, type, values, isGeneric });
    }
  }
  return index;
}

function indexFluors(fluors: readonly Fluor[]): ReadonlyMap<string, KnownFluor> {
  const index = new Map<string, KnownFluor>();
  for (const fluor of fluors) {
    if (fluor.kind !== 'conjugate' && fluor.kind !== 'protein') continue;
    const known = {
      name: fluor.name,
      laser: laserLabel(fluor.lasers[0]),
      isProtein: fluor.kind === 'protein',
    };
    for (const spelling of [fluor.name, ...fluor.aliases]) {
      index.set(normalizeMaterialKey(spelling), known);
    }
  }
  return index;
}

function indexTargets(): ReadonlyMap<string, TargetHit> {
  const index = new Map<string, TargetHit>();
  const addAll = (lexicon: string, isCytokine: boolean) => {
    const listed = new Set<string>();
    for (const name of splitList(lexicon)) {
      const key = normalizeMaterialKey(name);
      if (listed.has(key)) continue;
      listed.add(key);
      index.set(key, { isCytokine, name });
    }
  };
  addAll(TARGET_LEXICON, false);
  addAll(CYTOKINE_LEXICON, true);
  return index;
}

function indexVendors(): ReadonlyMap<string, string> {
  const index = new Map<string, string>();
  for (const chain of splitList(VENDOR_LEXICON)) {
    const aliases = splitAliases(chain);
    for (const alias of aliases) index.set(normalizeMaterialKey(alias), aliases[0]);
  }
  return index;
}

const lexiconByKey = indexLexicon();
const fluorByKey = indexFluors(BUILT_IN_CATALOG.fluors);
const conjugateByKey: ReadonlyMap<string, string> = new Map(
  splitList(CONJUGATE_LEXICON).flatMap(chain => {
    const aliases = splitAliases(chain);
    return aliases.map((alias): [string, string] => [normalizeMaterialKey(alias), aliases[0]]);
  })
);
const targetByKey = indexTargets();
const vendorByKey = indexVendors();
const makerByBrandKey: ReadonlyMap<string, string> = new Map(
  splitList(BRAND_MAKERS).flatMap(chain => {
    const [maker, ...brands] = splitAliases(chain);
    return brands.map((brand): [string, string] => [normalizeMaterialKey(brand), maker]);
  })
);

export const LISTED_MATERIAL_NAMES: readonly string[] = [...lexiconByKey.values()].map(
  hit => hit.name
);

export const VENDOR_NAMES: readonly string[] = splitList(VENDOR_LEXICON).map(
  chain => splitAliases(chain)[0]
);

export const isNonFluorConjugate = (name: string): boolean =>
  conjugateByKey.has(normalizeMaterialKey(name));

export const findFluorName = (name: string): string | undefined =>
  fluorByKey.get(normalizeMaterialKey(name))?.name;

const THERAPEUTIC_ANTIBODY = /\b[a-z]{3,}mab\b/i;

export const isTherapeuticAntibodyName = (name: string): boolean => THERAPEUTIC_ANTIBODY.test(name);

export const listWithAnd = (words: readonly string[]): string =>
  words.length < 2
    ? words.join('')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

const CD_MARKER_KEY = /^cd\d{1,3}[a-z]{0,2}$/;
const INTERLEUKIN_KEY = /^il\d{1,2}[a-z0-9]{0,3}$/;
const CYTOKINE_SPECIES_PREFIX =
  /^(rh|rm|h|m|r)(?=il\d|ifn|tnf|gmcsf|mcsf|gcsf|tgf|flt3|scf|egf|fgf|vegf|bmp|tpo|epo)/;
const MARKER_SPECIES_PREFIX = /^([hm])(?=cd\d)/;
const ANTI_TOKEN_PREFIX = /^(anti|α)[-‐–]?/i;

const isTargetKey = (key: string): boolean =>
  CD_MARKER_KEY.test(key) || INTERLEUKIN_KEY.test(key) || targetByKey.has(key);

const isCytokineKey = (key: string): boolean =>
  INTERLEUKIN_KEY.test(key) || targetByKey.get(key)?.isCytokine === true;

const TOKEN_SEPARATORS = /[\s,;()[\]]+/;
const LEADING_REAGENT_PREFIX = /^(SA|streptavidin|anti|α)-(?=[A-Z])/i;

const tokenize = (text: string): Token[] =>
  text
    .split(TOKEN_SEPARATORS)
    .flatMap(piece => piece.split(LEADING_REAGENT_PREFIX))
    .filter(piece => piece !== '')
    .map(piece => ({ text: piece, key: normalizeMaterialKey(piece) }))
    .filter(token => token.key !== '');

const toTargetToken = (token: Token): Token => {
  const text = token.text.replace(ANTI_TOKEN_PREFIX, '');
  const key = normalizeMaterialKey(text)
    .replace(CYTOKINE_SPECIES_PREFIX, '')
    .replace(MARKER_SPECIES_PREFIX, '');
  return { text, key };
};

const LONGEST_NAME_TOKENS = 7;
const LONGEST_VENDOR_TOKENS = 4;
const LONGEST_CONJUGATE_TOKENS = 2;
const LONGEST_TARGET_TOKENS = 4;

function findMatches<T>(
  tokens: readonly Token[],
  lookup: (key: string) => T | undefined,
  used: Set<number>,
  longestSpan = LONGEST_NAME_TOKENS
): TokenMatch<T>[] {
  const found: TokenMatch<T>[] = [];
  for (let length = Math.min(longestSpan, tokens.length); length >= 1; length--) {
    for (let start = 0; start + length <= tokens.length; start++) {
      const span = tokens.slice(start, start + length);
      if (span.some((token, offset) => used.has(start + offset) || !token.key)) continue;
      const hit = lookup(span.map(token => token.key).join(''));
      if (!hit) continue;
      for (let offset = 0; offset < length; offset++) used.add(start + offset);
      found.push({ start, length, hit, text: span.map(token => token.text).join(' ') });
    }
  }
  return found.sort((first, second) => first.start - second.start);
}

const tokenIndexes = ({ start, length }: { start: number; length: number }): number[] =>
  Array.from({ length }, (_, offset) => start + offset);

const UNIT_ALIASES: ReadonlyMap<string, string> = new Map([
  ['um', 'µM'],
  ['μm', 'µM'],
  ['µm', 'µM'],
  ['ug/ml', 'µg/mL'],
  ['μg/ml', 'µg/mL'],
  ['µg/ml', 'µg/mL'],
  ['mg/ml', 'mg/mL'],
  ['ng/ml', 'ng/mL'],
  ['pg/ml', 'pg/mL'],
  ['mm', 'mM'],
  ['nm', 'nM'],
  ['pm', 'pM'],
  ['m', 'M'],
  ['%', '%'],
  ['x', 'X'],
  ['×', 'X'],
  ['u/ml', 'U/mL'],
  ['iu/ml', 'IU/mL'],
  ['ul', 'µL'],
  ['µl', 'µL'],
  ['μl', 'µL'],
]);
const CONCENTRATION =
  /(?:^|\s)(\d+(?:\.\d+)?)\s*(mM|[uµμ]M|nM|pM|M|mg\/m[lL]|[uµμ]g\/m[lL]|ng\/m[lL]|pg\/m[lL]|I?U\/m[lL]|%|[x×](?!\s+(?:Genomics|Chromium|Visium|Xenium)\b))(?=$|[\s,;)])/;
const DILUTION = /(?:^|\s)1\s*:\s*(\d[\d,]*)(?=$|[\s,;)])/;
const VOLUME_PER_TEST =
  /(?:^|\s)(\d+(?:\.\d+)?)\s*([uµμ][lL])\s*(?:\/|per)\s*(?:test|sample|10\^?6 cells|well)/i;
const THOUSANDS_SEPARATORS = /,/g;

function extractAmount(text: string): { amount?: MaterialAmount; text: string } {
  const dilution = text.match(DILUTION);
  if (dilution) {
    return {
      amount: { value: dilution[1].replace(THOUSANDS_SEPARATORS, ''), unit: '1:N' },
      text: text.replace(dilution[0], ' '),
    };
  }
  const perTest = text.match(VOLUME_PER_TEST);
  if (perTest) {
    return { amount: { value: perTest[1], unit: 'µL' }, text: text.replace(perTest[0], ' ') };
  }
  const concentration = text.match(CONCENTRATION);
  if (concentration) {
    const unit = UNIT_ALIASES.get(concentration[2].toLowerCase()) ?? concentration[2];
    return {
      amount: { value: concentration[1], unit },
      text: text.replace(concentration[0], ' '),
    };
  }
  return { text };
}

const REGEX_SPECIAL_CHARACTERS = /[.*+?^${}()|[\]\\]/g;
const WORD_GAP = '[\\s,;()\\[\\]-]*';
const SPACE_BEFORE_PUNCTUATION = /\s+([,;])/g;
const DOUBLED_COMMA = /,\s*,/g;

const escapeForRegex = (text: string): string => text.replace(REGEX_SPECIAL_CHARACTERS, '\\$&');

const removeWords = (text: string, words: readonly string[]): string =>
  text
    .replace(new RegExp(words.map(escapeForRegex).join(WORD_GAP), 'i'), ' ')
    .replace(SPACE_BEFORE_PUNCTUATION, '$1')
    .replace(DOUBLED_COMMA, ',');

const WORD_START = /\b\w/g;
const titleCase = (text: string): string =>
  text.replace(WORD_START, letter => letter.toUpperCase());

const isFilled = (entry: [string, string | undefined]): entry is [string, string] =>
  entry[1] !== undefined && entry[1] !== '';

const withoutBlanks = (fields: Fields): Record<string, string> =>
  Object.fromEntries(Object.entries(fields).filter(isFilled));

const WHITESPACE_RUNS = /\s+/g;
const RRID = /\bRRID\s*:\s*([A-Za-z]+[_:][\w-]+(?::[\w-]+)*)/i;
const CATALOG =
  /(?:\bcat(?:alog)?\.?\s*(?:no\.?|#|number)?\s*:?\s*([A-Za-z0-9][\w.\-/]{2,})|#\s*([A-Za-z0-9][\w.\-/]{3,}))/i;
const BARE_CATALOG = /^\s*([A-Za-z0-9][\w.\-/]{2,})\s*[;,]?\s*$/;
const LOT = /\blot\s*(?:#|no\.?)?\s*:?\s*([A-Za-z0-9][\w-]{2,})/i;
const CATALOG_AFTER_VENDOR = /^(?=[\w.-]*\d)[A-Za-z0-9][\w.-]{2,}$/;
const SMALL_NUMBER = /^\d{1,3}(\.\d+)?$/;
const WELL_COUNT = /^\d+-well$/i;
const TRAILING_CATALOG = /^(?=(?:\D*\d){5})[A-Za-z0-9][A-Za-z0-9.-]{4,}$/;
const MSD_REAGENT_CATALOG = /^R\d{2}[A-Z]{2}(?:-\d)?$/;
const CAS_NUMBER = /\bCAS(?:\s*(?:no\.?|#|number))?\s*:?\s*(\d{2,7}-\d{2}-\d)\b/i;
const LONG_DASHES = /[\u2013\u2014]/g;
const BRACKETS = /[()[\]]/g;
const LONG_NUMBER = /^\d{5,}$/;
const LIST_MARKS = /\s*[|·•]\s*/g;
const EDGE_PUNCTUATION = /^[\s,;:-]+|[\s,;:-]+$/g;

function isKnownWord(word: string): boolean {
  const token = { text: word, key: normalizeMaterialKey(word) };
  return (
    lexiconByKey.has(token.key) ||
    fluorByKey.has(token.key) ||
    findTarget(toTargetToken(token).key) !== undefined ||
    isCloneSpelling(word)
  );
}

function withTrailingCatalog(text: string, values: Record<string, string>): string {
  if (values['catalog']) return text;
  const words = text.split(' ');
  const last = words.at(-1) ?? '';
  const isCatalog =
    (TRAILING_CATALOG.test(last) || MSD_REAGENT_CATALOG.test(last)) && !isKnownWord(last);
  if (words.length < 2 || !isCatalog) return text;
  values['catalog'] = last;
  return words.slice(0, -1).join(' ');
}

function readIdentifierColumn(identifier: string, values: Record<string, string>): void {
  const rrid = identifier.match(RRID);
  if (rrid) values['rrid'] = rrid[1];
  const cas = identifier.match(CAS_NUMBER);
  if (cas) values['cas-number'] = cas[1];
  const lot = identifier.match(LOT);
  if (lot) values['lot'] = lot[1];
  const catalog =
    identifier.match(CATALOG) ??
    identifier.replace(RRID, ' ').replace(LOT, ' ').replace(BRACKETS, ' ').match(BARE_CATALOG);
  if (catalog) values['catalog'] = catalog[1] ?? catalog[2];
}

function detachVendor(text: string, values: Record<string, string>): string {
  const tokens = tokenize(text);
  const knownNames = findMatches(tokens, key => lexiconByKey.get(key), new Set());
  const vendorHit = findMatches(
    tokens,
    key => vendorByKey.get(key),
    new Set(),
    LONGEST_VENDOR_TOKENS
  ).find(hit => hit.length < tokens.length);
  if (!vendorHit) {
    const maker = findMatches(tokens, key => makerByBrandKey.get(key), new Set())[0]?.hit;
    if (maker) values['source'] ??= maker;
    return text;
  }
  values['source'] ??= vendorHit.hit;
  const after = vendorHit.start + vendorHit.length;
  const nextText = tokens[after]?.text ?? '';
  const hasCatalogShape =
    (!values['catalog'] &&
      CATALOG_AFTER_VENDOR.test(nextText) &&
      !SMALL_NUMBER.test(nextText) &&
      !WELL_COUNT.test(nextText)) ||
    LONG_NUMBER.test(nextText);
  const followsTheName = vendorHit.start > 0;
  const isCatalogAfterVendor = hasCatalogShape && (followsTheName || !isKnownWord(nextText));
  if (isCatalogAfterVendor) values['catalog'] = nextText;
  const vendorIndexes = new Set(tokenIndexes(vendorHit));
  const isPartOfLongerName = knownNames.some(
    name =>
      name.length >= vendorHit.length && tokenIndexes(name).some(index => vendorIndexes.has(index))
  );
  if (isPartOfLongerName) return text;
  const vendorWords = tokens.slice(vendorHit.start, isCatalogAfterVendor ? after + 1 : after);
  return removeWords(
    text,
    vendorWords.map(token => token.text)
  );
}

const MAKER_CATALOGS: Readonly<Record<string, RegExp>> = {
  Sigma: /^[A-Z]{1,2}\d{4,5}$/,
  'Vector Laboratories': /^[A-Z]{1,2}-\d{4}$/,
  'R&D Systems': /^(?=\D*\d)[A-Z]{1,6}\d{1,5}[A-Z]{0,2}$/,
};

function withMakerCatalog(text: string, values: Record<string, string>): string {
  const source = values['source'] ?? '';
  const pattern = MAKER_CATALOGS[source];
  const words = text.split(' ');
  const last = words.at(-1) ?? '';
  const isCatalog = pattern?.test(last) && !isKnownWord(last);
  if (!isCatalog || values['catalog'] || words.length < 2) return text;
  values['catalog'] = last;
  const before = words.slice(0, -1);
  const makerWord = source.split(' ')[0].toLowerCase();
  return (before.at(-1)?.toLowerCase() === makerWord ? before.slice(0, -1) : before).join(' ');
}

const GIFT_WORDING = /\b(gifts?|kindly provided|provided by|donated by)\b/i;
const ADDGENE = /\baddgene/i;
const ADDGENE_NAME = 'Addgene';

function readIdentifiers(
  raw: string,
  { vendor, identifier }: MaterialGuessContext
): { text: string; nameWithMaker: string; values: Record<string, string> } {
  const typed = raw.replace(LONG_DASHES, '-').replace(WHITESPACE_RUNS, ' ').trim();
  let text = typed;
  const values: Record<string, string> = {};
  if (vendor && !GIFT_WORDING.test(vendor)) {
    values['source'] = vendorByKey.get(normalizeMaterialKey(vendor)) ?? vendor;
  }
  if (identifier) readIdentifierColumn(identifier.replace(LONG_DASHES, '-'), values);
  if (!values['source'] && ADDGENE.test(`${identifier ?? ''} ${values['rrid'] ?? ''}`)) {
    values['source'] = ADDGENE_NAME;
  }
  const cas = text.match(CAS_NUMBER);
  if (cas) {
    values['cas-number'] = cas[1];
    text = text.replace(cas[0], ' ');
  }
  const rrid = text.match(RRID);
  if (rrid) {
    values['rrid'] = rrid[1];
    text = text.replace(rrid[0], ' ');
  }
  const catalog = text.match(CATALOG);
  if (catalog) {
    values['catalog'] = catalog[1] ?? catalog[2];
    text = text.replace(catalog[0], ' ');
  }
  const lot = text.match(LOT);
  if (lot) {
    values['lot'] = lot[1];
    text = text.replace(lot[0], ' ');
  }
  const nameWithMaker = withTrailingCatalog(text.replace(WHITESPACE_RUNS, ' ').trim(), values);
  text = withMakerCatalog(
    detachVendor(nameWithMaker, values)
      .replace(LIST_MARKS, ' ')
      .replace(WHITESPACE_RUNS, ' ')
      .replace(EDGE_PUNCTUATION, ''),
    values
  );
  return {
    text: withoutVehicle(text, values) || typed,
    nameWithMaker: nameWithMaker.replace(EDGE_PUNCTUATION, '') || typed,
    values,
  };
}

const IN_VEHICLE = /\s+in\s+(\d[\d.,]*\s*[a-zµμ%/]+\s+)?([^,;()]+)$/i;

function withoutVehicle(text: string, values: Record<string, string>): string {
  const vehicle = text.match(IN_VEHICLE);
  const solvent = vehicle && lexiconByKey.get(normalizeMaterialKey(vehicle[2]));
  if (!vehicle || solvent?.type !== 'Solvent') return text;
  values['vehicle'] ??= solvent.name;
  values['solvent'] ??= solvent.name;
  const amount = vehicle[1]?.trim();
  return `${text.slice(0, vehicle.index)}${amount ? ` ${amount}` : ''}`;
}

const FOUR_CHARACTER_ID = /^\d[A-Za-z0-9]{3}$/;
const DNA_SEQUENCE = /^(?:5'\s*-?\s*)?([ACGTUNRYKMSWBDHVI\s/*\-[\]]{12,})(?:\s*-?\s*3')?$/i;
const BASE_RUN = /[ACGTU]{10,}/i;
const SPACES_AND_DASHES = /[\s-]/g;
const NON_BASES = /[^ACGTU]/gi;
const SEQUENCE_PUNCTUATION = /[\s\-/*[\]]/g;
const MIN_BASE_SHARE = 0.85;

function guessAccession(text: string): GuessOutcome | undefined {
  for (const token of text.split(' ')) {
    if (FOUR_CHARACTER_ID.test(token)) continue;
    const rule = REPOSITORY_ACCESSIONS.find(({ pattern }) => pattern.test(token));
    if (rule) {
      return {
        group: 'soft',
        type: 'Dataset',
        why: `${token} is a ${rule.repository} ID`,
        source: 'pattern',
        fields: { repository: rule.repository, 'accession-number': token },
      };
    }
  }
  return undefined;
}

function guessDnaSequence(text: string): GuessOutcome | undefined {
  const sequence = text.match(DNA_SEQUENCE)?.[1];
  if (!sequence || !BASE_RUN.test(sequence.replace(SPACES_AND_DASHES, ''))) return undefined;
  const baseShare =
    sequence.replace(NON_BASES, '').length / sequence.replace(SEQUENCE_PUNCTUATION, '').length;
  if (baseShare <= MIN_BASE_SHARE) return undefined;
  return {
    group: 'mol',
    type: 'Oligo',
    why: 'reads as a DNA sequence',
    source: 'pattern',
    fields: { sequence: sequence.replace(WHITESPACE_RUNS, '').toUpperCase() },
  };
}

const ADDED_PART = /\s+(?:with|w\/)\s+.*$/i;

function guessSupply(text: string): GuessOutcome | undefined {
  const shape = guessSupplyShape(text.replace(ADDED_PART, '') || text);
  if (!shape) return undefined;
  return {
    group: 'supplies',
    type: shape.type,
    why: `"${shape.match}" reads as a ${shape.type.toLowerCase()}`,
    source: 'pattern',
    fields: shape.values,
  };
}

const ANTI_WORD = /(^|[\s(])(anti|α)\s?-?\s?(?!anti|biotic|fade|mycotic|body|bodies|oxidant|gen)/i;
const DOUBLE_ANTI = /anti-anti/i;

const fluorFinder =
  (yours: ReadonlyMap<string, KnownFluor>) =>
  (key: string): KnownFluor | undefined => {
    const fluor = fluorByKey.get(key) ?? yours.get(key);
    return fluor?.isProtein ? undefined : fluor;
  };

const findTarget = (key: string): TargetHit | undefined =>
  isTargetKey(key)
    ? { isCytokine: isCytokineKey(key), name: targetByKey.get(key)?.name }
    : undefined;

const longestThenLatest = <T>(first: TokenMatch<T>, second: TokenMatch<T>): number =>
  second.length - first.length || second.start - first.start;

const CLONE_JOINED = /-clone\b/gi;
const PHOSPHO_MARK = /\b[Pp]hospho|\bp-?(?=[A-Z]{2,})/;
const PHOSPHO_SITES =
  /\b(?:p?[STY]|Ser|Thr|Tyr)\d{2,4}(?:\s*\/\s*(?:p?[STY]|Ser|Thr|Tyr)\d{2,4})*\b/;
const MARKER_PAIR_TOKEN = /^CD\d+[a-z]?(?:\/CD\d+[a-z]?)+$/i;

function markerPairHits(tokens: readonly Token[], used: Set<number>): TokenMatch<TargetHit>[] {
  return tokens.flatMap((token, start) => {
    if (used.has(start) || !MARKER_PAIR_TOKEN.test(token.text)) return [];
    used.add(start);
    return [{ start, length: 1, hit: { isCytokine: false, name: token.text }, text: token.text }];
  });
}
const FLUOR_AFTER_SLASH = /(\w)\/(?!CD\d)(?=(?:[A-Z][A-Za-z]*\d+|APC|PE|FITC|PerCP|HRP)\b)/g;
const MULTIMER_JOINED = /\b(tetramers?|dextramers?|pentamers?|multimers?)-/gi;
const METAL_TAG =
  /\b(\d{2,3})(?:\s?(La|Pr|Nd|Sm|Eu|Gd|Tb|Dy|Ho|Er|Tm|Yb|Lu|Cd|Pt|Bi)|(Y|In|Ir|Rh))\b/i;

function metalTagOf(nameText: string): string | undefined {
  const metal = nameText.match(METAL_TAG);
  if (!metal) return undefined;
  const element = metal[2] ?? metal[3];
  return `${metal[1]}${element.charAt(0).toUpperCase()}${element.slice(1).toLowerCase()}`;
}

const VEHICLE_OR_MARKER_TYPES: ReadonlySet<string> = new Set([
  'Solvent',
  'Antibiotic or selection agent',
]);

const isVehicleOrMarkerHit = (match: TokenMatch<LexiconHit>) =>
  VEHICLE_OR_MARKER_TYPES.has(match.hit.type);

const preferredLexiconHit = (
  first: TokenMatch<LexiconHit>,
  second: TokenMatch<LexiconHit>
): number =>
  Number(isVehicleOrMarkerHit(first)) - Number(isVehicleOrMarkerHit(second)) ||
  longestThenLatest(first, second);

const isInstrumentNamedAsTarget = ({ hit, text }: TokenMatch<LexiconHit>): boolean =>
  hit.group === 'equip' && findTarget(normalizeMaterialKey(text)) !== undefined;

const WITH_KEYS: ReadonlySet<string> = new Set(['with', 'w']);

const isAddedIngredient = (tokens: readonly Token[], hit: TokenMatch<LexiconHit>): boolean => {
  const withAt = tokens.findIndex(token => WITH_KEYS.has(token.key));
  return withAt > 0 && hit.start > withAt;
};

function analyzeWords(text: string, yours: ReadonlyMap<string, KnownFluor>): WordAnalysis {
  const { amount, text: withoutAmount } = extractAmount(text);
  const phosphoSites = PHOSPHO_MARK.test(withoutAmount)
    ? withoutAmount.match(PHOSPHO_SITES)?.[0]
    : undefined;
  const nameText =
    (phosphoSites ? withoutAmount.replace(phosphoSites, ' ') : withoutAmount)
      .replace(CLONE_JOINED, ' clone')
      .replace(MULTIMER_JOINED, '$1 ')
      .replace(FLUOR_AFTER_SLASH, '$1 ')
      .replace(WHITESPACE_RUNS, ' ')
      .trim() || text;
  const tokens = tokenize(nameText);
  const used = new Set<number>();
  const listedHits = findMatches(tokens, key => lexiconByKey.get(key), used);
  const fluorHits = findMatches(tokens, fluorFinder(yours), used);
  const conjugateHits = findMatches(
    tokens,
    key => conjugateByKey.get(key),
    used,
    LONGEST_CONJUGATE_TOKENS
  );
  const hasAnti = ANTI_WORD.test(nameText) && !DOUBLE_ANTI.test(nameText);
  const isWordedAsAntibody =
    hasAnti ||
    fluorHits.length > 0 ||
    conjugateHits.length > 0 ||
    metalTagOf(nameText) !== undefined ||
    ANTIBODY_WORD.test(nameText) ||
    CLONE_AFTER_WORD.test(nameText) ||
    knownCloneIn(nameText) !== undefined;
  const instrumentsNamedAsTargets = isWordedAsAntibody
    ? listedHits.filter(isInstrumentNamedAsTarget)
    : [];
  for (const index of instrumentsNamedAsTargets.flatMap(tokenIndexes)) used.delete(index);
  const lexiconHits = listedHits.filter(match => !instrumentsNamedAsTargets.includes(match));
  const targetHits = [
    ...findMatches(tokens.map(toTargetToken), findTarget, used, LONGEST_TARGET_TOKENS),
    ...markerPairHits(tokens, used),
  ].sort((first, second) => first.start - second.start);
  return {
    text,
    lowerText: text.toLowerCase(),
    nameText,
    singleToken: text.includes(' ') ? undefined : text,
    amount,
    tokens,
    lexiconHits,
    lexiconHit: lexiconHits
      .filter(hit => !isAddedIngredient(tokens, hit))
      .sort(preferredLexiconHit)[0],
    fluorHits,
    fluor: fluorHits[0]?.hit,
    conjugateHits,
    conjugate: conjugateHits[0]?.hit ?? (targetHits.length ? metalTagOf(nameText) : undefined),
    targetHits,
    target: targetHits[0],
    hasAnti,
    keyword: KEYWORD_RULES.find(rule => rule.pattern.test(nameText)),
    phosphoSites,
  };
}

const SPECIES_WORDS: PickTable = [
  [/\b(anti-?|α-?)?(human|hu|h)\b/i, 'Human'],
  [/\b(anti-?|α-?)?(mouse|murine|ms)\b/i, 'Mouse'],
  [/\b(anti-?|α-?)?(rat)\b/i, 'Rat'],
  [/\b(non-human primate|nhp|rhesus|cynomolgus|monkey)\b/i, 'Non-human primate'],
];
const speciesWordOf = (nameText: string): string | undefined => pickFirst(nameText, SPECIES_WORDS);
const KIT_WORD = /\bkits?\b/i;
const ORGANISM_STRAIN =
  /\b(C57BL\/\d\w*|BALB\/c\w*|NOD[.\w/-]*scid\w*|NSG|DBA\/\d\w*|C3H\/\w+|FVB\/N\w*|129S\d\w*|CD-1|Swiss Webster)\b/i;
const MICROBE_NAME = /^[A-Z]\.\s?[a-z]{4,}\b/;
const KIT_IN_NAME = /kit/i;
const RECOMBINANT_NAME = /\brecombinant\b|^r[hm]/i;
const ANTI_TARGET_WORDS = /\b(anti|α)-?\s*\w+/gi;
const HUMAN_CYTOKINE_NAME = /^r?h(?=IL|IFN|TNF|GM|M-|G-|TGF|FLT|SCF|EGF|FGF|VEGF|BMP|TPO|EPO)/i;
const MOUSE_CYTOKINE_NAME = /^r?m(?=IL|IFN|TNF|GM|M-|G-|TGF|FLT|SCF|EGF|FGF|VEGF|BMP|TPO|EPO)/i;

const keywordOutcome = (rule: KeywordRule, { nameText, amount }: WordAnalysis): GuessOutcome => ({
  group: rule.group,
  type: rule.type,
  why: rule.why ?? `"${(nameText.match(rule.pattern) ?? [''])[0].trim()}" in the name`,
  source: 'pattern',
  amount,
});

function recombinantSpecies(nameText: string): string | undefined {
  const named = pickFirst(nameText.replace(ANTI_TARGET_WORDS, ''), SPECIES_WORDS);
  if (named) return named;
  if (HUMAN_CYTOKINE_NAME.test(nameText)) return 'Human';
  return MOUSE_CYTOKINE_NAME.test(nameText) ? 'Mouse' : undefined;
}

const recombinantOutcome = (
  { nameText, amount }: WordAnalysis,
  target: TokenMatch<TargetHit>
): GuessOutcome => ({
  group: 'chem',
  type: 'Recombinant protein',
  why: `${target.text} is a cytokine or growth factor`,
  amount,
  fields: { species: recombinantSpecies(nameText) },
});

function labelledReagentOutcome(
  { fluor, conjugate, amount }: WordAnalysis,
  { hit, text }: TokenMatch<LexiconHit>
): GuessOutcome {
  const fields: Fields = { ...hit.values };
  if (fluor !== undefined || conjugate !== undefined) {
    fields['conjugate'] = fluor?.name ?? conjugate;
  }
  if (hit.type === 'Dye' && fluor?.laser) fields['laser'] = fluor.laser;
  const known = fields['target'] === 'Viability' ? 'viability dye' : hit.type.toLowerCase();
  return { group: 'ab', type: hit.type, why: `${text}: known ${known}`, fields, amount };
}

const ISOTYPE_WORD = /\bisotype\b/i;
const ISOTYPE_CLONE =
  /\b(MOPC-\d+|MOPC-173|RTK\d{4}|MPC-11|eBR2a|RTK2071|RTK2758|HTK888|MOPC-141|P3\.6\.2\.8\.1)\b/i;
const SECONDARY =
  /\banti-?\s*(mouse|rabbit|rat|goat|human|chicken|donkey|hamster|armenian hamster|sheep|guinea pig|llama)\s*(ig[gmay]?\d?\w?|igg\s*\(h\s*\+\s*l\)|\(h\s*\+\s*l\)|h\s*\+\s*l|fc|f\(ab'?\)2|kappa|lambda)/i;
const SECONDARY_SPECIES_ONLY =
  /\banti-?\s*(mouse|rabbit|rat|goat|chicken|donkey|armenian hamster|hamster|sheep|guinea pig|llama)\b/i;
const HOST =
  /\b(mouse|rat|rabbit|goat|donkey|armenian hamster|syrian hamster|hamster|chicken|sheep|camelid|llama|alpaca|guinea pig|horse)\s+(anti|α|monoclonal|polyclonal|mab|igg|recombinant)/i;
const BIOTIN = /biotin/i;
const LEAF_FORMAT = /leaf/i;
const CROSS_ADSORBED = /cross[-\s]?adsorbed|highly cross/i;
const ISOTYPE = /\b(ig[gmade])\s*(\d[a-c]?)?\s*,?\s*(κ|kappa|λ|lambda)?/i;
const KAPPA = /κ|kappa/i;
const IG_PREFIX = /^ig/i;
const ISOTYPE_HOSTS: PickTable = [
  [/\brat\b/i, 'Rat'],
  [/\bmouse\b/i, 'Mouse'],
  [/\brabbit\b/i, 'Rabbit'],
  [/hamster/i, 'Armenian hamster'],
];
const CLONE_AFTER_WORD =
  /\bclones?\s*:?\s*([A-Za-z0-9][\w./-]*(?:\s*,\s*(?=[\w./-]*[A-Za-z])(?=[\w./-]*\d)[A-Za-z0-9][\w./-]*)*)/i;
const CLONE_IN_PARENTHESES = /\(([A-Za-z0-9][\w./-]{1,13})\)/g;
const DIGIT = /\d/;
const LETTER = /[A-Za-z]/;
const NUMERIC_CLONE = /^\d{1,4}[-.]\d[\w.-]*$/;
const NOT_A_CLONE = /^(anti|α|totalseq)/i;
const LONGEST_CLONE = 14;
const HOST_BEFORE_ANTI = /\b(mouse|rat|rabbit|goat|donkey|hamster|chicken|sheep)\s+anti/gi;
const ANTIBODY_WORD = /\b(antibody|antibodies|monoclonal|polyclonal)\b/i;
const HUMAN_MARKER_NAME = /\bh(cd\d|il-?\d)/i;
const MOUSE_MARKER_NAME = /\bm(cd\d|il-?\d)/i;

function readsAsAntibody({
  nameText,
  lexiconHit,
  fluor,
  conjugate,
  target,
  hasAnti,
}: WordAnalysis): boolean {
  if (ISOTYPE_WORD.test(nameText) || ANTIBODY_WORD.test(nameText)) return true;
  if (isBareKnownClone(nameText)) return true;
  const isLabelled = fluor !== undefined || conjugate !== undefined;
  if (target) {
    if (isLabelled || hasAnti) return true;
    const isPlainMarker =
      !target.hit.isCytokine &&
      !lexiconHit &&
      BUILT_IN_CATALOG.find(target.text)?.kind !== 'protein';
    if (isPlainMarker) return true;
  }
  return (fluor !== undefined || hasAnti) && !lexiconHit;
}

const matchSecondary = (nameText: string, hasTarget: boolean): RegExpMatchArray | undefined =>
  nameText.match(SECONDARY) ??
  (hasTarget ? undefined : (nameText.match(SECONDARY_SPECIES_ONLY) ?? undefined));

const ANTI_LABEL = /\banti-?\s*(APC|PE|FITC|biotin)\b/i;
const NORMAL_IGG = /\bnormal\s+(mouse|rabbit|rat|goat|donkey|sheep|hamster|human)\s+igg\b/i;

function conjugateNameOf({ nameText, fluor, conjugate }: WordAnalysis): string | undefined {
  if (fluor) return fluor.name;
  if (BIOTIN.test(nameText)) return 'Biotin';
  return conjugate && !LEAF_FORMAT.test(conjugate) ? conjugate : undefined;
}

function secondaryOutcome(
  { nameText, amount }: WordAnalysis,
  secondary: RegExpMatchArray,
  { hostSpecies, conjugateName }: AntibodyLabel
): GuessOutcome {
  const isotypePart = secondary[2] ? ` ${secondary[2].replace(WHITESPACE_RUNS, '')}` : '';
  const species = secondary[1] ? titleCase(secondary[1]) : undefined;
  return {
    group: 'ab',
    type: 'Secondary reagent',
    why: `"${secondary[0].trim()}" marks a secondary`,
    amount,
    fields: {
      'host-species': hostSpecies,
      'target-species-and-isotype': species ? `${species}${isotypePart}` : undefined,
      conjugate: conjugateName,
      'cross-adsorbed': CROSS_ADSORBED.test(nameText) ? 'Yes' : undefined,
    },
  };
}

function isotypeNameOf(nameText: string): string | undefined {
  const isotype = nameText.match(ISOTYPE);
  if (!isotype) return undefined;
  const lightChain = isotype[3] ? `, ${KAPPA.test(isotype[3]) ? 'κ' : 'λ'}` : '';
  return `${isotype[1].replace(IG_PREFIX, 'Ig')}${isotype[2] ?? ''}${lightChain}`;
}

const isotypeOutcome = (
  { nameText, amount }: WordAnalysis,
  { hostSpecies, conjugateName }: AntibodyLabel
): GuessOutcome => ({
  group: 'ab',
  type: 'Isotype control',
  why: '"isotype" in the name',
  amount,
  fields: {
    isotype: isotypeNameOf(nameText),
    clone: nameText.match(CLONE_AFTER_WORD)?.[1] ?? nameText.match(ISOTYPE_CLONE)?.[0],
    'host-species': hostSpecies ?? pickFirst(nameText, ISOTYPE_HOSTS),
    conjugate: conjugateName,
  },
});

const isCloneToken = (token: Token, index: number, consumed: ReadonlySet<number>): boolean =>
  !consumed.has(index) &&
  !metalTagOf(token.text) &&
  !ANTIBODY_STOP_WORDS.has(token.key) &&
  DIGIT.test(token.text) &&
  (LETTER.test(token.text) || NUMERIC_CLONE.test(token.text)) &&
  token.text.length <= LONGEST_CLONE &&
  !NOT_A_CLONE.test(token.text) &&
  !IG_PREFIX.test(token.text);

function cloneOf({
  nameText,
  tokens,
  fluorHits,
  conjugateHits,
  targetHits,
}: WordAnalysis): string | undefined {
  const afterWord = nameText.match(CLONE_AFTER_WORD)?.[1];
  if (afterWord) return afterWord;
  const consumed = new Set([...fluorHits, ...conjugateHits, ...targetHits].flatMap(tokenIndexes));
  const inParentheses = [...nameText.matchAll(CLONE_IN_PARENTHESES)]
    .map(match => match[1])
    .find(text => {
      const token = { text, key: normalizeMaterialKey(text) };
      return isCloneToken(token, -1, consumed) && !findTarget(toTargetToken(token).key);
    });
  if (inParentheses) return inParentheses;
  return tokens.find((token, index) => isCloneToken(token, index, consumed))?.text;
}

function reactivityOf(nameText: string): string | undefined {
  const named = pickFirst(nameText.replace(HOST_BEFORE_ANTI, 'anti'), SPECIES_WORDS);
  if (named) return named;
  if (HUMAN_MARKER_NAME.test(nameText)) return 'Human';
  return MOUSE_MARKER_NAME.test(nameText) ? 'Mouse' : undefined;
}

function antibodyWhy({ fluorHits, target, hasAnti }: WordAnalysis): string {
  if (fluorHits.length > 0) return `${fluorHits[0].text} is a fluor`;
  if (!target) return '"anti-" marks an antibody';
  const kind = target.hit.isCytokine ? 'cytokine' : 'marker';
  return `${target.text.replace(ANTI_TOKEN_PREFIX, '')} is a ${kind}${hasAnti ? ', with "anti-"' : ''}`;
}

const REACTIVITY_PREFIXES: Readonly<Record<string, string>> = { Human: 'h', Mouse: 'm', Rat: 'r' };
const SPECIES_BEFORE_MARKER = /^[hm](?=CD\d)/i;
const UPPERCASE_LETTER = /[A-Z]/;

interface MarkerNames {
  full: string;
  short: string;
}

const markerByKey: ReadonlyMap<string, MarkerNames> = new Map(
  splitList(MARKER_COMMON_NAMES).flatMap(chain => {
    const [common, cd] = splitAliases(chain);
    const names = { full: `${common} (${cd})`, short: common };
    return [
      [normalizeMaterialKey(common), names],
      [normalizeMaterialKey(cd), names],
    ] as const;
  })
);

const markerNamesOf = (name: string): MarkerNames =>
  markerByKey.get(normalizeMaterialKey(name)) ?? { full: name, short: name };

function targetNamesOf({ text, hit }: TokenMatch<TargetHit>): MarkerNames {
  const bare = text.replace(ANTI_TOKEN_PREFIX, '').replace(SPECIES_BEFORE_MARKER, '');
  return markerNamesOf(hit.name ?? (UPPERCASE_LETTER.test(bare) ? bare : bare.toUpperCase()));
}

const MARKER_ALTERNATIVES = /[/(),]/;
const SUBUNIT_LETTER = /(\d)[a-z]$/;

const markerFamilies = (target: string): Set<string> =>
  new Set(
    target
      .split(MARKER_ALTERNATIVES)
      .map(part => normalizeMaterialKey(part).replace(SUBUNIT_LETTER, '$1'))
      .filter(Boolean)
  );

const isCloneSpelling = (text: string): boolean =>
  knownCloneIn(text)?.clone.toLowerCase() === text.trim().toLowerCase();

const LONGEST_UNLISTED_TARGET = 4;
const SEVERAL_ANTIBODIES = /\b(panel|cocktail|screening)\b/i;
const HYPHENATED_ANTI = /^(anti|α)[-‐–]/i;

function unexplainedWords(words: WordAnalysis, clone: string | undefined): string[] {
  const { tokens, fluorHits, conjugateHits, lexiconHits, targetHits } = words;
  const consumed = new Set(
    [...fluorHits, ...conjugateHits, ...lexiconHits, ...targetHits].flatMap(tokenIndexes)
  );
  const cloneKeys = new Set((clone ?? '').split(',').map(normalizeMaterialKey));
  return tokens
    .filter((_, index) => !consumed.has(index))
    .map(token => token.text.replace(HYPHENATED_ANTI, ''))
    .filter(text => {
      const key = normalizeMaterialKey(text);
      return key && !ANTIBODY_STOP_WORDS.has(key) && !cloneKeys.has(key) && !NOT_A_CLONE.test(text);
    });
}

function unlistedTargetOf(words: WordAnalysis, clone: string | undefined): string | undefined {
  const { hasAnti, nameText } = words;
  if ((!hasAnti && !ANTIBODY_WORD.test(nameText)) || SEVERAL_ANTIBODIES.test(nameText)) {
    return undefined;
  }
  const unexplained = unexplainedWords(words, clone);
  return unexplained.length && unexplained.length <= LONGEST_UNLISTED_TARGET
    ? unexplained.join(' ')
    : undefined;
}

const withPhosphoSites = (
  names: MarkerNames | undefined,
  sites: string | undefined
): MarkerNames | undefined =>
  names && sites
    ? {
        full: `${names.full} ${sitesWritten(sites)}`,
        short: `${names.short} ${sitesWritten(sites)}`,
      }
    : names;

const RESIDUE_LETTERS: Readonly<Record<string, string>> = { ser: 'S', thr: 'T', tyr: 'Y' };
const PHOSPHO_SITE = /p?(Ser|Thr|Tyr|[STY])(\d+)/gi;

const sitesWritten = (sites: string): string =>
  sites
    .replace(/\s+/g, '')
    .replace(
      PHOSPHO_SITE,
      (_, residue: string, position: string) =>
        `p${RESIDUE_LETTERS[residue.toLowerCase()] ?? residue.toUpperCase()}${position}`
    );

const isBareKnownClone = (nameText: string): boolean =>
  knownCloneIn(nameText)?.clone.toLowerCase() === nameText.trim().toLowerCase();

function agreeingClone(
  nameText: string,
  typedTarget: MarkerNames | undefined,
  typedReactivity: string | undefined
): KnownClone | undefined {
  const known = knownCloneIn(nameText);
  if (!known || (typedReactivity && !reactsWith(known, typedReactivity))) return undefined;
  if (!typedTarget) return known;
  const typed = markerFamilies(typedTarget.full);
  return [...markerFamilies(known.target)].some(family => typed.has(family)) ? known : undefined;
}

const antibodyNameOf = (
  target: string | undefined,
  reactivity: string | undefined,
  conjugateName: string | undefined
): string | undefined =>
  target
    ? [`${(reactivity && REACTIVITY_PREFIXES[reactivity]) ?? ''}${target}`, conjugateName]
        .filter(Boolean)
        .join(' ')
    : undefined;

function normalIggOutcome({ nameText, amount }: WordAnalysis): GuessOutcome | undefined {
  const normal = nameText.match(NORMAL_IGG);
  if (!normal) return undefined;
  const host = titleCase(normal[1]);
  return {
    group: 'ab',
    type: 'Isotype control',
    why: `"${normal[0]}" is a control`,
    amount,
    fields: { isotype: `${host} IgG`, 'host-species': host },
  };
}

function antibodyOutcome(words: WordAnalysis): GuessOutcome | undefined {
  const { nameText, target, fluor, amount } = words;
  const normalIgg = normalIggOutcome(words);
  if (normalIgg) return normalIgg;
  const secondary = matchSecondary(nameText, target !== undefined);
  if (!secondary && !readsAsAntibody(words)) return undefined;
  const host = nameText.match(HOST)?.[1];
  const label = {
    hostSpecies: host ? titleCase(host) : undefined,
    conjugateName: conjugateNameOf(words),
  };
  if (secondary) return secondaryOutcome(words, secondary, label);
  if (ISOTYPE_WORD.test(nameText)) return isotypeOutcome(words, label);
  const antiLabel = nameText.match(ANTI_LABEL);
  if (antiLabel) {
    return {
      group: 'ab',
      type: 'Secondary reagent',
      why: `"${antiLabel[0].trim()}" binds a label`,
      amount,
      fields: {
        'target-species-and-isotype': antiLabel[1],
        conjugate: metalTagOf(nameText) ?? label.conjugateName,
      },
    };
  }
  const listedTarget = words.targetHits.find(hit => !isCloneSpelling(hit.text));
  const typedTarget = listedTarget && targetNamesOf(listedTarget);
  const typedReactivity = reactivityOf(nameText);
  const fromClone = agreeingClone(nameText, typedTarget, typedReactivity);
  const clone = fromClone?.clone ?? cloneOf(words);
  const targetNames = withPhosphoSites(
    typedTarget ?? (fromClone && markerNamesOf(fromClone.target)),
    words.phosphoSites
  );
  const reactivity = typedReactivity ?? fromClone?.reactivity;
  return {
    group: 'ab',
    type: 'Antibody',
    why: fromClone && !typedTarget ? `${fromClone.clone}: known clone` : antibodyWhy(words),
    name: SEVERAL_ANTIBODIES.test(nameText)
      ? undefined
      : antibodyNameOf(targetNames?.short, typedReactivity, label.conjugateName),
    amount,
    fields: {
      target: targetNames?.full ?? unlistedTargetOf(words, clone),
      clone,
      'host-species': label.hostSpecies ?? fromClone?.host,
      isotype: fromClone?.isotype,
      reactivity,
      conjugate: label.conjugateName,
      laser: fluor?.laser,
    },
  };
}

const MIXTURE_MARK = /\+|\bwith\b|\bin\b|\bsupplemented\b|\bcontaining\b|%/i;
const VERSION = /\bv?(\d+(?:\.\d+){0,3})\b/i;
const GLUCOSE_LEVELS: PickTable = [
  [/high[-\s]?glucose|4\.5\s*g\/l/, 'High'],
  [/low[-\s]?glucose|1\s*g\/l/, 'Low'],
  [/no[-\s]?glucose|glucose[-\s]free/, 'None'],
];
const PHENOL_RED_FREE = /phenol[-\s]?red[-\s]?free|no phenol|without phenol/;
const GLUTAMINE_FORMS: PickTable = [
  [/glutamax/, 'GlutaMAX'],
  [/no[-\s]?glutamine|without (l-)?glutamine|glutamine[-\s]free/, 'None'],
  [/(with |\+ ?)(l-)?glutamine/, 'L-glutamine'],
];
const BUFFER_STRENGTH = /(\d+(?:\.\d+)?)\s*[x×]\b/i;
const WITHOUT_CALCIUM =
  /(without|no|w\/o|minus|-)\s*(ca|calcium)|ca\/mg[-\s]?free|calcium[-\s]?free|\(-\)\s*ca/i;
const WITH_CALCIUM = /(with|w\/|\+)\s*(ca|calcium)|\(\+\)\s*ca/i;
const HEAT_INACTIVATED = /heat[-\s]?inactivated|\bhi[-\s]/i;
const WITH_DAPI = /(with|\+|w\/)\s*dapi/i;
const WITHOUT_DAPI = /without dapi|no dapi/i;
const GENOTYPE_MARK = /(-\/-|fl\/fl|\bcre\b|\bko\b|knock)/i;
const GENOTYPE_WORD = /\S*(-\/-|fl\/fl|cre|ko)\S*/i;
const GENERIC_MOUSE_NAME = /^(mice|mouse|mus musculus)$/i;
const SPECIES_NAME = /^[A-Z]\.\s|^[A-Z][a-z]+ [a-z]+$|^[A-Z][a-z]+$|^yeast$/;
const AAV_SEROTYPE = /\bAAV[-\s]?(\d+|DJ|PHP\.\w+)\b/i;
const VSV_G = /\bVSV-?G\b/i;
const ANTICOAGULANTS: PickTable = [
  [/\bedta\b/, 'EDTA'],
  [/heparin/, 'Heparin'],
  [/citrate|acd/, 'Citrate'],
];
const PRESERVATIONS: PickTable = [
  [/ffpe|paraffin/, 'FFPE'],
  [/frozen|oct|snap/, 'Frozen'],
  [/fresh/, 'Fresh'],
];

function calciumAndMagnesiumOf(text: string): string | undefined {
  if (WITHOUT_CALCIUM.test(text)) return 'Without';
  return WITH_CALCIUM.test(text) ? 'With' : undefined;
}

function dapiOf(text: string): string | undefined {
  if (WITH_DAPI.test(text)) return 'With';
  return WITHOUT_DAPI.test(text) ? 'Without' : undefined;
}

function microbialDetails(lexiconHits: readonly TokenMatch<LexiconHit>[]): Fields {
  const microbes = lexiconHits
    .filter(match => match.hit.type === 'Microbial strain')
    .map(match => match.text);
  const species = microbes.find(microbe => SPECIES_NAME.test(microbe));
  return { species, strain: microbes.find(microbe => microbe !== species) };
}

function typeDetails(
  { text, lowerText, nameText, lexiconHits }: WordAnalysis,
  { hit, text: matchedName }: TokenMatch<LexiconHit>
): Fields {
  switch (hit.type) {
    case 'Software':
      return { version: nameText.match(VERSION)?.[1] };
    case 'Dataset':
      return { repository: matchedName };
    case 'Medium':
      return {
        glucose: pickFirst(lowerText, GLUCOSE_LEVELS),
        'phenol-red': PHENOL_RED_FREE.test(lowerText) ? 'No' : undefined,
        glutamine: pickFirst(lowerText, GLUTAMINE_FORMS),
      };
    case 'Buffer': {
      const strength = text.match(BUFFER_STRENGTH);
      return {
        strength: strength ? `${strength[1]}×` : undefined,
        'calcium-and-magnesium': calciumAndMagnesiumOf(text),
      };
    }
    case 'Supplement':
      return { 'heat-inactivated': HEAT_INACTIVATED.test(text) ? 'Yes' : undefined };
    case 'Coating or matrix':
      return { matrix: matchedName };
    case 'Mounting medium':
      return { dapi: dapiOf(text) };
    case 'Recombinant protein':
      return { species: pickFirst(text, SPECIES_WORDS) };
    case 'Organism':
      return {
        genotype: GENOTYPE_MARK.test(text) ? text.match(GENOTYPE_WORD)?.[0] : undefined,
        strain:
          hit.values['species'] === 'Mouse' && !GENERIC_MOUSE_NAME.test(matchedName)
            ? matchedName
            : undefined,
      };
    case 'Microbial strain':
      return microbialDetails(lexiconHits);
    case 'Virus or vector':
      return {
        'serotype-or-pseudotype': (text.match(AAV_SEROTYPE) ?? text.match(VSV_G))?.[0],
      };
    case 'Body fluid':
      return { anticoagulant: pickFirst(lowerText, ANTICOAGULANTS) };
    case 'Tissue':
      return { preservation: pickFirst(lowerText, PRESERVATIONS) };
    default:
      return {};
  }
}

function mixtureOutcome(
  { text, lexiconHits }: WordAnalysis,
  { hit }: TokenMatch<LexiconHit>
): GuessOutcome | undefined {
  const ingredients = lexiconHits.filter(
    match => match.hit.group === 'media' || match.hit.group === 'chem'
  );
  const hasBase = ingredients.some(match => match.hit.group === 'media');
  if (
    ingredients.length < 2 ||
    !hasBase ||
    !MIXTURE_MARK.test(text) ||
    hit.type === 'Fix or perm'
  ) {
    return undefined;
  }
  return {
    group: 'media',
    type: ingredients.some(match => match.hit.type === 'Medium') ? 'Medium' : 'Buffer',
    why: `a mix of ${listWithAnd(ingredients.map(match => match.text))}`,
    name: text,
    fields: { [RECIPE_FIELD]: text },
  };
}

function instrumentOutcome(
  nameWithMaker: string,
  { hit, text }: TokenMatch<LexiconHit>,
  values: Record<string, string>,
  amount: MaterialAmount | undefined
): GuessOutcome {
  const { source, ...valuesWithoutSource } = values;
  return {
    group: hit.group,
    type: hit.type,
    why: `${text}: known ${hit.type.toLowerCase()}`,
    name: nameWithMaker,
    amount,
    baseValues: valuesWithoutSource,
    fields: {
      ...hit.values,
      model: hit.isGeneric ? undefined : text,
      manufacturer: source,
    },
  };
}

function lexiconOutcome(
  nameWithMaker: string,
  words: WordAnalysis,
  lexiconHit: TokenMatch<LexiconHit>,
  values: Record<string, string>
): GuessOutcome {
  const { hit, text } = lexiconHit;
  const { amount } = words;
  const mixture = mixtureOutcome(words, lexiconHit);
  if (mixture) return mixture;
  if (hit.group === 'equip') return instrumentOutcome(nameWithMaker, lexiconHit, values, amount);
  if (amount && (hit.type === 'Chemical' || (hit.type === 'Solvent' && amount.unit !== '%'))) {
    return { group: 'media', type: 'Stock solution', why: `${text} with a concentration`, amount };
  }
  const known = hit.type === 'Other' ? 'supply' : hit.type.toLowerCase();
  return {
    group: hit.group,
    type: hit.type,
    why: `${text}: known ${known}`,
    amount,
    fields: { ...hit.values, ...typeDetails(words, lexiconHit) },
  };
}

const PEPTIDE_SEQUENCE = /^[ACDEFGHIKLMNPQRSTVWY]{7,40}$/;
const PDB_ID = /^\d[A-Za-z][A-Za-z0-9]{2}$/;

type TableHeading = Pick<MaterialGuessContext, 'groupHint' | 'typeHint'>;

const headingOutcome = (group: MaterialLexiconGroup, type?: string): GuessOutcome => ({
  group,
  type: type ?? 'Other',
  why: 'from the table heading above it',
  source: type ? 'pattern' : 'none',
});

function fallbackOutcome(
  { singleToken, amount }: WordAnalysis,
  { groupHint, typeHint }: TableHeading
): GuessOutcome {
  if (singleToken && PEPTIDE_SEQUENCE.test(singleToken)) {
    return {
      group: 'chem',
      type: 'Peptide',
      why: 'reads as a peptide sequence',
      source: 'pattern',
      fields: { sequence: singleToken },
    };
  }
  if (singleToken && PDB_ID.test(singleToken)) {
    return {
      group: 'soft',
      type: 'Dataset',
      why: `${singleToken} reads as a PDB ID`,
      source: 'pattern',
      fields: { repository: 'PDB', 'accession-number': singleToken },
    };
  }
  if (amount) {
    return {
      group: 'media',
      type: 'Stock solution',
      why: 'has a concentration',
      source: 'pattern',
      amount,
    };
  }
  if (groupHint) return headingOutcome(groupHint, typeHint);
  return { group: UNSORTED_GROUP, type: 'Other', why: 'not recognized', source: 'none' };
}

function guessFromWords(
  nameWithMaker: string,
  words: WordAnalysis,
  values: Record<string, string>,
  heading: TableHeading
): GuessOutcome {
  const outcome = guessFromWordsAlone(nameWithMaker, words, values, heading);
  const { groupHint, typeHint } = heading;
  return groupHint && typeHint && outcome.group !== groupHint && !words.lexiconHit
    ? headingOutcome(groupHint, typeHint)
    : outcome;
}

function guessFromWordsAlone(
  nameWithMaker: string,
  words: WordAnalysis,
  values: Record<string, string>,
  heading: TableHeading
): GuessOutcome {
  const { nameText, lexiconHit, fluor, conjugate, target, hasAnti, keyword, amount } = words;
  if (keyword?.type === 'Multimer') return multimerOutcome(keyword, words);
  if (keyword && OVERRIDING_KEYWORD_TYPES.has(keyword.type)) return keywordOutcome(keyword, words);
  if (!lexiconHit && ORGANISM_STRAIN.test(nameText)) {
    return {
      group: 'bio',
      type: 'Organism',
      why: `${nameText.match(ORGANISM_STRAIN)?.[0]} is a mouse strain`,
      source: 'pattern',
      fields: { species: 'Mouse', strain: nameText.match(ORGANISM_STRAIN)?.[0] },
    };
  }
  if (!lexiconHit && MICROBE_NAME.test(nameText)) {
    return {
      group: 'bio',
      type: 'Microbial strain',
      why: 'reads as a species name',
      source: 'pattern',
    };
  }
  const isKitOfSomethingElse =
    lexiconHit?.hit.group === 'ab' || lexiconHit?.hit.type === 'Fix or perm';
  if (
    KIT_WORD.test(nameText) &&
    !isKitOfSomethingElse &&
    !(lexiconHit && KIT_IN_NAME.test(lexiconHit.text))
  ) {
    const type = keyword?.group === 'kits' ? keyword.type : 'Kit';
    return { group: 'kits', type, why: '"kit" in the name', source: 'pattern', amount };
  }
  const isPlainName = !fluor && !conjugate && !hasAnti;
  if (isPlainName && keyword && !lexiconHit && DECISIVE_KEYWORD_TYPES.has(keyword.type)) {
    return keywordOutcome(keyword, words);
  }
  if (isPlainName && target?.hit.isCytokine && RECOMBINANT_NAME.test(nameText)) {
    return recombinantOutcome(words, target);
  }
  if (lexiconHit?.hit.group === 'ab') return labelledReagentOutcome(words, lexiconHit);
  const antibody = antibodyOutcome(words);
  if (antibody) return antibody;
  if (lexiconHit) return lexiconOutcome(nameWithMaker, words, lexiconHit, values);
  if (target?.hit.isCytokine) return recombinantOutcome(words, target);
  if (keyword && !(target && keyword.type === 'Antibody')) return keywordOutcome(keyword, words);
  return fallbackOutcome(words, heading);
}

const assembleGuess = (
  outcome: GuessOutcome,
  defaultName: string,
  values: Record<string, string>
): MaterialGuess => ({
  group: outcome.group,
  type: outcome.type,
  name: outcome.name ?? defaultName,
  values: { ...(outcome.baseValues ?? values), ...withoutBlanks(outcome.fields ?? {}) },
  amount: outcome.amount,
  why: outcome.why,
  source: outcome.source ?? 'list',
});

const DRUG_TARGET = /\b([A-Za-z0-9-]{2,12})\s+inhibitor\b/i;
const MARKER_PAIR = /\bCD\d+[a-z]?(?:\/CD\d+[a-z]?)+\b/i;
const MULTIMER_WORDS =
  /\b(tetramers?|dextramers?|pentamers?|multimers?|easymers?|conjugated|MHC class I+|MHC-I+)\b/gi;

function multimerOutcome(rule: KeywordRule, words: WordAnalysis): GuessOutcome {
  const conjugateName = conjugateNameOf(words);
  const labels = [...words.fluorHits, ...words.conjugateHits].map(match => match.text);
  const specificity = removeWords(words.nameText.replace(MULTIMER_WORDS, ' '), labels)
    .replace(/[[\]]/g, ' ')
    .replace(WHITESPACE_RUNS, ' ')
    .trim();
  return {
    ...keywordOutcome(rule, words),
    fields: {
      specificity: specificity || undefined,
      conjugate: conjugateName,
      laser: words.fluor?.laser,
    },
  };
}

const TARGET_GENE_FIELD = 'target-gene';
const SOURCE_SAMPLE_FIELD = 'source-sample';
const MICROBE_BINOMIAL = /\b([A-Z])(?:[a-z]+|\.)\s?([a-z]{4,})\b/;
const FULL_BINOMIAL = /^([A-Z])[a-z]+ ([a-z]{4,})$/;

const listedBinomials: ReadonlyMap<string, string> = new Map(
  LISTED_MATERIAL_NAMES.flatMap(name => {
    const binomial = name.match(FULL_BINOMIAL);
    return binomial ? [[`${binomial[1]} ${binomial[2]}`, name] as const] : [];
  })
);

function microbeSpeciesOf(nameText: string): string | undefined {
  const binomial = nameText.match(MICROBE_BINOMIAL);
  if (!binomial) return undefined;
  return listedBinomials.get(`${binomial[1]} ${binomial[2]}`) ?? binomial[0];
}

function withDetailsFromText(
  outcome: GuessOutcome,
  { nameText, target }: WordAnalysis
): GuessOutcome {
  const fieldKeys = new Set(
    materialTypeOf(outcome.group, outcome.type).fields.map(definition => definition.key)
  );
  const speciesFrom = outcome.type === 'Microbial strain' ? microbeSpeciesOf : speciesWordOf;
  const species =
    outcome.fields?.['species'] ?? (fieldKeys.has('species') ? speciesFrom(nameText) : undefined);
  const spots = fieldKeys.has('spots-per-well') ? spotsPerWellOf(nameText) : undefined;
  const analytes = fieldKeys.has('analytes') ? knownKitAnalytes(nameText) : undefined;
  const drugTarget =
    outcome.type === 'Drug or inhibitor' ? nameText.match(DRUG_TARGET)?.[1] : undefined;
  const targetGene =
    fieldKeys.has(TARGET_GENE_FIELD) && target ? targetNamesOf(target).short : undefined;
  const sourceSample = fieldKeys.has(SOURCE_SAMPLE_FIELD) ? speciesWordOf(nameText) : undefined;
  const pathway = outcome.type === 'Stimulant' ? nameText.match(MARKER_PAIR)?.[0] : undefined;
  return {
    ...outcome,
    fields: {
      ...(drugTarget && { target: drugTarget }),
      ...(targetGene && { [TARGET_GENE_FIELD]: targetGene }),
      ...(sourceSample && { [SOURCE_SAMPLE_FIELD]: sourceSample }),
      ...(pathway && { 'target-or-pathway': pathway }),
      ...(spots && { 'spots-per-well': spots }),
      ...(analytes && { analytes }),
      ...outcome.fields,
      ...(species && { species }),
    },
  };
}

const asListed = (name: string): string =>
  UPPERCASE_LETTER.test(name) ? name : `${name.charAt(0).toUpperCase()}${name.slice(1)}`;

const listedSpellingOf = ({ nameText, lexiconHit }: WordAnalysis): string =>
  lexiconHit && normalizeMaterialKey(lexiconHit.text) === normalizeMaterialKey(nameText)
    ? asListed(lexiconHit.hit.name)
    : nameText;

function guessFromText(
  raw: string,
  context: MaterialGuessContext,
  fluors: readonly ProtocolFluor[]
): MaterialGuess {
  const { text, nameWithMaker, values } = readIdentifiers(raw, context);
  const patternOutcome = guessAccession(text) ?? guessDnaSequence(text) ?? guessSupply(text);
  if (patternOutcome) return assembleGuess(patternOutcome, text, values);
  const words = analyzeWords(text, indexFluors(fluors.map(yourFluor)));
  return assembleGuess(
    withDetailsFromText(guessFromWords(nameWithMaker, words, values, context), words),
    listedSpellingOf(words),
    values
  );
}

const SET_BY_YOU = 'set by you';

function withTherapeuticAntibody(guess: MaterialGuess): MaterialGuess {
  const antibody = guess.name.match(THERAPEUTIC_ANTIBODY)?.[0];
  if (!antibody || guess.group === 'ab') return guess;
  return {
    ...guess,
    group: 'ab',
    type: 'Antibody',
    why: `${antibody} is a therapeutic antibody`,
  };
}

export function guessMaterial(
  raw: string,
  { knownTypes: kinds, fluors: fluors, yourNames, referenceMatches }: MaterialKnowledge,
  context: MaterialGuessContext = {}
): MaterialGuess {
  const tidy = withTherapeuticAntibody(guessFromText(raw, context, fluors));
  const yourName = yourNames?.get(normalizeMaterialKey(tidy.name));
  const named = yourName ? { ...tidy, name: yourName } : tidy;
  const guess = named.source === 'none' ? guessFromReferenceLists(named, referenceMatches) : named;
  const memory =
    kinds.get(normalizeMaterialKey(guess.name)) ?? kinds.get(normalizeMaterialKey(raw));
  const filed =
    !memory || (memory.group === guess.group && memory.type === guess.type)
      ? guess
      : {
          ...guess,
          group: memory.group,
          type: memory.type,
          why: memory.why ?? 'you filed it this way before',
          source: 'yours' as const,
        };
  const listed = withListFacts(withDrugMaker(filed), referenceMatches);
  const chosen = context.chosenKind
    ? { ...listed, ...context.chosenKind, why: SET_BY_YOU }
    : listed;
  return withPastedColumns(chosen, context.columns);
}

const MESO_SCALE = 'Meso Scale Discovery';
const MERCK_SHARP_DOHME = 'Merck Sharp & Dohme';
const therapeuticBrandKeys = new Set(splitList(THERAPEUTIC_BRANDS).map(normalizeMaterialKey));

const isTherapeutic = (guess: MaterialGuess): boolean =>
  guess.type === 'Drug or inhibitor' ||
  THERAPEUTIC_ANTIBODY.test(guess.name) ||
  tokenize(guess.name).some(token => therapeuticBrandKeys.has(token.key));

const withDrugMaker = (guess: MaterialGuess): MaterialGuess =>
  guess.values['source'] === MESO_SCALE && isTherapeutic(guess)
    ? { ...guess, values: { ...guess.values, source: MERCK_SHARP_DOHME } }
    : guess;

function withPastedColumns(
  guess: MaterialGuess,
  columns: MaterialGuessContext['columns']
): MaterialGuess {
  if (!columns?.length) return guess;
  const keys = new Set(materialTypeOf(guess.group, guess.type).fields.map(({ key }) => key));
  const pasted = columns.flatMap(([header, value]) =>
    keys.has(fieldKey(header)) ? [[fieldKey(header), value] as const] : []
  );
  return pasted.length
    ? { ...guess, values: { ...guess.values, ...Object.fromEntries(pasted) } }
    : guess;
}

import { UNIT_REGISTRY, unitScale, type SavedTerm, type UnitKind } from '@odysseus/shared-schemas';

import {
  kindKey,
  nameKey,
  type BoardName,
  type CalculationGap,
  type KindIndex,
} from '../formulas/boardCalculation';
import { dimensionKey, RATIO_NOTATION } from '../formulas/quantities';
import { lowerLead } from '../values/valueNames';

import {
  ASSAY_SETUP_TERMS,
  MIX_VOLUME_PER_WELL,
  formsOnEveryLabware,
  isPerSample,
  PER_WELL_TERMS,
  perLabwareKind,
  SAMPLE_NOUNS,
  TERMS,
  TOP_AMOUNT,
  TOP_CONCENTRATION,
  TOP_DILUTION,
  TOTAL_WELL_VOLUME,
  WELLS,
  type SampleNoun,
  type Term,
} from './termList';

const kindOf = (unit: string) => UNIT_REGISTRY.find(entry => entry.id === unit)?.kind;

const unitOf = (entry: BoardName) =>
  entry.kind === 'value' || entry.kind === 'calculation' ? entry.unit : '';

function fitsUnit(term: Term, entry: BoardName) {
  if (!term.unitKind) return true;
  const kind = kindOf(unitOf(entry));
  return !kind || kind === term.unitKind;
}

const spellingsOf = (term: Term): readonly string[] => [term.word, ...term.alsoAccepted];

const recognizedSpellingsOf = (term: Term): readonly string[] => [
  ...spellingsOf(term),
  ...(term.formerly ?? []),
];

export const isSpellingOf = (label: string, word: string): boolean =>
  TERMS.some(
    term =>
      term.word === word &&
      recognizedSpellingsOf(term).some(spelling => nameKey(spelling) === nameKey(label))
  );

const spellingsOnEveryLabware = (term: Term): readonly string[] =>
  formsOnEveryLabware(term).flatMap(recognizedSpellingsOf);

const CONCENTRATION_DIMENSIONS = new Set(
  [
    { mass: 1, volume: -1 },
    { amount: 1, volume: -1 },
    { count: 1, volume: -1 },
  ].map(dimensionKey)
);

export const isConcentrationUnit = (unit: string): boolean =>
  CONCENTRATION_DIMENSIONS.has(dimensionKey(unitScale(unit)?.dimension ?? {}));

export function seriesTopTerm(unit: string): Term {
  if (unit === RATIO_NOTATION) return TOP_DILUTION;
  return isConcentrationUnit(unit) ? TOP_CONCENTRATION : TOP_AMOUNT;
}

const ASSAY_SETUP_KEYS = new Set(ASSAY_SETUP_TERMS.map(term => term.key));

export const isAssaySetting = (termKey: string | undefined): boolean =>
  !!termKey && ASSAY_SETUP_KEYS.has(termKey);

export function totalWellVolumeGap(
  assaySetupTitle: string,
  noun: SampleNoun = 'well'
): CalculationGap {
  const { word } = perLabwareKind(TOTAL_WELL_VOLUME, noun);
  const example = noun === 'well' ? ' 80 µL' : '';
  return {
    problem: `Needs the ${lowerLead(word)}: add "${word}${example}" under ${assaySetupTitle}`,
    need: word,
  };
}

function findInNouns(
  kinds: KindIndex,
  term: Term,
  owners: readonly string[],
  nouns: readonly (SampleNoun | undefined)[]
): BoardName | undefined {
  for (const owner of owners) {
    for (const noun of nouns) {
      const entry = kinds.byKind.get(kindKey({ term: term.key, noun, owner }));
      if (entry && fitsUnit(term, entry)) return entry;
    }
  }
  return undefined;
}

export function findTerm(
  kinds: KindIndex,
  term: Term,
  owners: readonly string[],
  noun?: SampleNoun
): BoardName | undefined {
  if (!isPerSample(term)) return findInNouns(kinds, term, owners, [undefined]);
  return findInNouns(kinds, term, owners, noun ? [noun, ...SAMPLE_NOUNS] : SAMPLE_NOUNS);
}

export const sampleNounsOf = (kinds: KindIndex, owners: readonly string[]): SampleNoun[] =>
  SAMPLE_NOUNS.filter(noun => findTermOn(kinds, WELLS, owners, noun));

export const findTermOn = (
  kinds: KindIndex,
  term: Term,
  owners: readonly string[],
  noun: SampleNoun
): BoardName | undefined =>
  findInNouns(kinds, term, owners, [isPerSample(term) ? noun : undefined]);

function termMatches(name: string, unit: string, ownerKeys: ReadonlySet<string>) {
  const key = nameKey(name);
  const unitKind = kindOf(unit);
  const ownerOf = (spellings: readonly string[]) =>
    spellings.flatMap(spelling => {
      const ending = nameKey(spelling);
      if (key === ending) return [{ of: '', length: ending.length }];
      if (!key.endsWith(` ${ending}`)) return [];
      const of = name.trim().slice(0, -ending.length).trim();
      return ownerKeys.has(nameKey(of)) ? [{ of, length: ending.length }] : [];
    });
  return TERMS.flatMap(term =>
    (isPerSample(term) ? SAMPLE_NOUNS : [undefined]).flatMap(noun => {
      const form = noun ? perLabwareKind(term, noun) : term;
      const fits = !term.unitKind || !unitKind || term.unitKind === unitKind;
      return [
        ...ownerOf(spellingsOf(form)).map(found => ({ ...found, isCurrent: true })),
        ...ownerOf(form.formerly ?? []).map(found => ({ ...found, isCurrent: false })),
      ].map(found => ({ term, noun, fits, ...found }));
    })
  );
}

type TermMatch = ReturnType<typeof termMatches>[number];

const isBetterMatch = (a: TermMatch, b: TermMatch) =>
  a.length !== b.length
    ? a.length > b.length
    : a.isCurrent !== b.isCurrent
      ? a.isCurrent
      : a.fits && !b.fits;

const NO_OWNERS: ReadonlySet<string> = new Set();

export function termOfName(
  name: string,
  unit: string,
  ownerKeys: ReadonlySet<string> = NO_OWNERS
): SavedTerm | undefined {
  if (!nameKey(name)) return undefined;
  const best = termMatches(name, unit, ownerKeys).reduce<TermMatch | undefined>(
    (kept, match) => (!kept || isBetterMatch(match, kept) ? match : kept),
    undefined
  );
  return (
    best && {
      key: best.term.key,
      ...(best.noun && { noun: best.noun }),
      ...(best.of && { of: best.of }),
    }
  );
}

const PER_LABWARE_KIND_SPELLINGS: ReadonlyArray<[noun: SampleNoun, spelling: string]> = [
  ...PER_WELL_TERMS,
  MIX_VOLUME_PER_WELL,
].flatMap(term =>
  SAMPLE_NOUNS.flatMap(noun =>
    recognizedSpellingsOf(perLabwareKind(term, noun)).map((spelling): [SampleNoun, string] => [
      noun,
      nameKey(spelling),
    ])
  )
);

export function perSampleNounOf(name: string): SampleNoun | undefined {
  const key = nameKey(name);
  return PER_LABWARE_KIND_SPELLINGS.find(
    ([, spelling]) => key === spelling || key.endsWith(` ${spelling}`)
  )?.[0];
}

export function withPerLabwareKind(text: string, name: string): string {
  const noun = perSampleNounOf(name);
  return noun && /\d/.test(text) && !text.endsWith(`/${noun}`) ? `${text}/${noun}` : text;
}

const termsSpelled = (label: string) => {
  const key = nameKey(label);
  return TERMS.filter(term =>
    spellingsOnEveryLabware(term).some(spelling => nameKey(spelling) === key)
  );
};

export const termMeaning = (label: string): string | undefined =>
  termsSpelled(label).find(term => term.meaning)?.meaning;

const KIND_WORDS: Partial<Record<UnitKind, string>> = {
  percent: 'a %',
  volume: 'a volume',
  mass: 'a mass',
  'cell-count': 'a number of cells',
  'count-conc': 'cells/mL',
  time: 'a time',
  temperature: 'a temperature',
};

export function unitMismatch(label: string, unit: string): string | undefined {
  const kind = kindOf(unit);
  const terms = termsSpelled(label).filter(term => term.unitKind);
  if (!kind || !terms.length || terms.some(term => term.unitKind === kind)) return undefined;
  const [term] = terms;
  const expected = (term.unitKind && KIND_WORDS[term.unitKind]) ?? term.unit;
  return `${term.word} should be ${expected}, so the math isn't using it`;
}

export function settledValue(label: string, unit: string): { label: string; unit: string } {
  const term = TERMS.find(
    candidate =>
      spellingsOf(candidate).some(spelling => nameKey(spelling) === nameKey(label)) &&
      (!unit || !candidate.unitKind || kindOf(unit) === candidate.unitKind)
  );
  return term ? { label: term.word, unit: unit || (term.unit ?? '') } : { label, unit };
}

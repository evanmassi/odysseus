import { guessMaterial } from './materialGuesser';
import { materialFromGuess } from './materialItems';
import { EMPTY_LAB_MEMORY } from './materialMemory';
import {
  groupMatchesByKey,
  guessFromReferenceLists,
  referenceLookupKeys,
  withListFacts,
} from './referenceGuess';

import type { MaterialGuess } from './materialGuesser';
import type { ReferenceMatch } from './referenceLists';

const unsorted = (name: string): MaterialGuess => ({
  group: 'unsorted',
  type: '',
  name,
  values: {},
  why: '',
  source: 'none',
});

const match = (
  key: string,
  list: ReferenceMatch['list'],
  name: string,
  facts: Record<string, string> = {}
): ReferenceMatch => ({ key, list, id: `${list}:${name}`, name, facts });

const HELA_FACTS = {
  species: 'Human',
  sex: 'Female',
  diseases: 'Endocervical adenocarcinoma|HPV-related',
  tissue: 'Uterus, cervix',
};

const knowing = (matches: ReferenceMatch[]) => ({
  knownTypes: new Map(),
  fluors: [],
  referenceMatches: groupMatchesByKey(matches),
});

const withListFactsFor = (guess: MaterialGuess, matches: ReferenceMatch[]) =>
  withListFacts(guess, groupMatchesByKey(matches));

const guessWith = (name: string, matches: ReferenceMatch[]) =>
  guessFromReferenceLists(unsorted(name), groupMatchesByKey(matches));

describe('guessing from the big lists', () => {
  it('files a cell line and a chemical, keeping the name as typed', () => {
    expect(guessWith('HeLa', [match('hela', 'cellosaurus', 'HeLa')])).toMatchObject({
      group: 'bio',
      type: 'Cell line',
      name: 'HeLa',
      why: 'HeLa: a cell line in Cellosaurus',
      source: 'reference',
    });
    expect(guessWith('Rapamycin', [match('rapamycin', 'chebi', 'sirolimus')])).toMatchObject({
      group: 'chem',
      type: 'Chemical',
      name: 'Rapamycin',
      why: 'Rapamycin: in ChEBI as sirolimus',
    });
  });

  it('leaves a name unsorted when a gene shares it or the lists disagree', () => {
    expect(
      guessWith('cat', [match('cat', 'chebi', 'cat'), match('cat', 'hgnc', 'CAT')]).source
    ).toBe('none');
    expect(
      guessWith('K562', [match('k562', 'cellosaurus', 'K-562'), match('k562', 'chebi', 'K562')])
        .source
    ).toBe('none');
  });

  it('lets a gene’s old nickname pass, so THP-1 is still a cell line', () => {
    expect(
      guessWith('THP-1', [match('thp1', 'cellosaurus', 'THP-1'), match('thp1', 'hgnc', 'GLI2')])
        .type
    ).toBe('Cell line');
  });

  it('needs a short name to be the entry’s own name, not a nickname', () => {
    expect(guessWith('PD1', [match('pd1', 'chebi', 'protectin D1')]).source).toBe('none');
    expect(guessWith('CHX1', [match('chx1', 'chebi', 'CHX1')]).type).toBe('Chemical');
  });

  it('files a cell line only when the name looks like one', () => {
    expect(guessWith('Focus', [match('focus', 'cellosaurus', 'FOCUS')]).source).toBe('none');
    expect(guessWith('MOLM-13', [match('molm13', 'cellosaurus', 'MOLM-13')]).type).toBe(
      'Cell line'
    );
  });

  it('asks only for keys long enough to mean something', () => {
    expect(referenceLookupKeys(['JM', 'MOLM-13', 'molm 13'])).toEqual(['molm13']);
  });

  it('never overrides a name the hand lists already know', () => {
    const known = {
      knownTypes: new Map(),
      fluors: [],
      referenceMatches: groupMatchesByKey([match('jurkat', 'chebi', 'Jurkat')]),
    };
    expect(guessMaterial('Jurkat', known)).toMatchObject({ type: 'Cell line', source: 'list' });
  });

  it('settles the type under a catch-all table heading, but only within its group', () => {
    const chebi = knowing([match('zebularine', 'chebi', 'zebularine')]);
    expect(guessMaterial('Zebularine', chebi, { groupHint: 'chem' })).toMatchObject({
      group: 'chem',
      type: 'Chemical',
      source: 'reference',
    });
    expect(guessMaterial('Zebularine', chebi, { groupHint: 'ab' })).toMatchObject({
      group: 'ab',
      type: 'Other',
      why: 'from the table heading above it',
    });
  });
});

describe('details from the big lists', () => {
  it('fills a known cell line’s blank fields from Cellosaurus', () => {
    const guess = guessMaterial(
      'HeLa',
      knowing([match('hela', 'cellosaurus', 'HeLa', HELA_FACTS)])
    );
    expect(guess.why).toMatch(/details from Cellosaurus$/);
    expect(materialFromGuess(guess, EMPTY_LAB_MEMORY).values).toMatchObject({
      species: 'Human',
      sex: 'Female',
      disease: 'Endocervical adenocarcinoma; HPV-related',
      'tissue-of-origin': 'Uterus, cervix',
      rrid: 'cellosaurus:HeLa',
    });
  });

  it('fills a chemical’s weight, formula and CAS number, but not a protein weighed in kDa', () => {
    const facts = { mass: '173.212', formula: 'C8H15NO3', cas: '72741-87-8' };
    const chemical = guessMaterial(
      'swainsonine',
      knowing([match('swainsonine', 'chebi', 'swainsonine', facts)])
    );
    expect(materialFromGuess(chemical, EMPTY_LAB_MEMORY).values).toMatchObject({
      'molecular-weight': '173.212',
      formula: 'C8H15NO3',
      'cas-number': '72741-87-8',
    });
    const protein = { ...chemical, type: 'Recombinant protein', listFacts: undefined };
    expect(withListFactsFor(protein, [match('swainsonine', 'chebi', 'swainsonine', facts)])).toBe(
      protein
    );
  });

  it('takes a nickname’s details once the type is settled, when only one entry has it', () => {
    const facts = { mass: '78.136', formula: 'C2H6OS', cas: '67-68-5' };
    const guess = guessMaterial(
      'DMSO',
      knowing([match('dmso', 'chebi', 'dimethyl sulfoxide', facts)])
    );
    expect(guess.type).toBe('Solvent');
    expect(guess.listFacts).toMatchObject({ 'cas-number': '67-68-5' });
  });

  it('lets what you remembered win over the list, and skips an unclear entry', () => {
    const memory = {
      ...EMPTY_LAB_MEMORY,
      materials: {
        hela: {
          group: 'bio',
          type: 'Cell line',
          values: { 'tissue-of-origin': 'Cervix' },
          units: {},
          customFields: [],
          shownFields: [],
        },
      },
    };
    const guess = guessMaterial(
      'HeLa',
      knowing([match('hela', 'cellosaurus', 'HeLa', HELA_FACTS)])
    );
    expect(materialFromGuess(guess, memory).values['tissue-of-origin']).toBe('Cervix');
    const unclear = guessMaterial(
      'HeLa',
      knowing([
        match('hela', 'cellosaurus', 'HeLa S3', HELA_FACTS),
        match('hela', 'cellosaurus', 'HeLa 229', HELA_FACTS),
      ])
    );
    expect(unclear.listFacts).toBeUndefined();
  });

  it('takes a cell line’s details only from the entry its typed RRID names', () => {
    const hela = { ...match('hela', 'cellosaurus', 'HeLa', HELA_FACTS), id: 'CVCL_0030' };
    const helaS3 = { ...match('hela', 'cellosaurus', 'HeLa S3', HELA_FACTS), id: 'CVCL_1922' };
    const elsewhere = guessMaterial('HeLa RRID:CVCL_1922', knowing([hela]));
    const unlisted = guessMaterial('HeLa RRID:CVCL_1922', knowing([]));
    expect(elsewhere.why).not.toMatch(/Cellosaurus/);
    expect(materialFromGuess(elsewhere, EMPTY_LAB_MEMORY).values).toEqual(
      materialFromGuess(unlisted, EMPTY_LAB_MEMORY).values
    );
    const named = guessMaterial('HeLa RRID:cvcl_1922', knowing([hela, helaS3]));
    expect(named.listFacts).toMatchObject({ rrid: 'CVCL_1922', species: 'Human' });
  });
});

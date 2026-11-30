import { guessMaterial } from './materialGuesser';
import { groupMatchesByKey, guessFromReferenceLists, referenceLookupKeys } from './referenceGuess';

import type { MaterialGuess } from './materialGuesser';
import type { ReferenceMatch } from '@odysseus/shared-schemas';

const unsorted = (name: string): MaterialGuess => ({
  group: 'unsorted',
  type: '',
  name,
  values: {},
  why: '',
  source: 'none',
});

const match = (key: string, list: ReferenceMatch['list'], name: string): ReferenceMatch => ({
  key,
  list,
  id: `${list}:${name}`,
  name,
  facts: {},
});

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
});

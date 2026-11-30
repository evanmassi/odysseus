import { parseReferenceList } from './ReferenceListLoadJob';

describe('parseReferenceList', () => {
  it('keys an entry by its name and every synonym, and keeps only filled facts', () => {
    const tsv = [
      'id\tname\tsynonyms\tmass\tformula',
      'CHEBI:9168\tsirolimus\t(-)-Rapamycin|Rapamune|rapamycin\t914.187\t',
      'CHEBI:63954\tionomycin\t\t709.018\tC41H72O9',
      '',
    ].join('\n');
    expect(parseReferenceList(tsv)).toEqual([
      {
        id: 'CHEBI:9168',
        name: 'sirolimus',
        keys: ['sirolimus', 'rapamycin', 'rapamune'],
        facts: { mass: '914.187' },
      },
      {
        id: 'CHEBI:63954',
        name: 'ionomycin',
        keys: ['ionomycin'],
        facts: { mass: '709.018', formula: 'C41H72O9' },
      },
    ]);
  });
});

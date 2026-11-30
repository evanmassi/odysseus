import { KNOWN_CLONES, knownCloneIn } from './antibodyClones';
import { guessMaterial } from './materialGuesser';

const known = { knownTypes: new Map(), fluors: [] };
const guess = (text: string) => guessMaterial(text, known);

describe('known antibody clones', () => {
  it('fills target, host, isotype and reactivity from a clone and a fluor', () => {
    expect(guess('UCHT1 BV421')).toMatchObject({
      type: 'Antibody',
      why: 'UCHT1: known clone',
      values: {
        target: 'CD3',
        clone: 'UCHT1',
        'host-species': 'Mouse',
        isotype: 'IgG1, κ',
        reactivity: 'Human',
      },
    });
  });

  it('reads a bare known clone as an antibody', () => {
    expect(guess('OKT3')).toMatchObject({
      type: 'Antibody',
      values: { target: 'CD3', isotype: 'IgG2a, κ' },
    });
  });

  it('agrees with a typed target of the same family', () => {
    expect(guess('anti-mouse CD3 145-2C11 FITC').values).toMatchObject({
      'host-species': 'Armenian hamster',
      isotype: 'IgG1, κ',
    });
    expect(guess('B220 RA3-6B2 PE').values).toMatchObject({ 'host-species': 'Rat' });
  });

  it('finds clones with slashes and dots', () => {
    expect(guess('M1/70 APC').values).toMatchObject({ target: 'CD11b', reactivity: 'Mouse' });
    expect(guess('53-6.7 BV605').values).toMatchObject({ target: 'CD8a', isotype: 'IgG2a, κ' });
  });

  it('fills nothing from a clone that contradicts what was typed', () => {
    const wrongTarget = guess('CD45 GK1.5 PE').values;
    expect(wrongTarget['host-species']).toBeUndefined();
    expect(wrongTarget['target']).toBe('CD45');
    const wrongSpecies = guess('anti-human CD4 GK1.5 FITC').values;
    expect(wrongSpecies['isotype']).toBeUndefined();
  });

  it('needs a known clone alone to be the whole name before calling it an antibody', () => {
    expect(guess('pLKO 1A8 plasmid').type).not.toBe('Antibody');
  });

  it('keeps every clone spelling unique and every entry complete', () => {
    const spellings = KNOWN_CLONES.map(clone => clone.clone.toLowerCase());
    expect(new Set(spellings).size).toBe(spellings.length);
    expect(KNOWN_CLONES.every(clone => clone.target && clone.host && clone.isotype)).toBe(true);
    expect(knownCloneIn('clone M5/114.15.2')?.clone).toBe('M5/114.15.2');
  });
});

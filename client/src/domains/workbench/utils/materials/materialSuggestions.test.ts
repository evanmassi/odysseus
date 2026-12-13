import { blankProtocol } from '../protocolFile/blankProtocol';

import { materialFromGuess } from './materialItems';
import { EMPTY_LAB_MEMORY } from './materialMemory';
import { fieldSuggestions, knownNameSuggestions } from './materialSuggestions';

const material = (name: string, vendor: string) => {
  const item = materialFromGuess(
    { group: 'chem', type: 'Chemical', name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  item.values['source'] = vendor;
  return item;
};

describe('fieldSuggestions', () => {
  it('offers values used elsewhere first, then the built-in vendor list', () => {
    const protocol = blankProtocol();
    protocol.materials.items = [material('A', 'Acme Bio'), material('B', 'Acme Bio')];
    const suggestions = fieldSuggestions(protocol, 'source', 'ac', 'other');
    expect(suggestions[0]).toBe('Acme Bio');
    expect(suggestions.length).toBeLessThanOrEqual(8);
    expect(fieldSuggestions(protocol, 'source', 'acme bio', 'other')).not.toContain('Acme Bio');
  });

  it('offers the built-in vendor list for Source and Manufacturer', () => {
    expect(fieldSuggestions(blankProtocol(), 'source', 'biol', 'other')).toContain('BioLegend');
    expect(fieldSuggestions(blankProtocol(), 'manufacturer', 'biol', 'other')).toContain(
      'BioLegend'
    );
  });
});

describe('knownNameSuggestions', () => {
  it('offers listed names that start with what is typed, then ones that contain it', () => {
    const names = knownNameSuggestions('hek2', []).map(suggestion => suggestion.name);
    expect(names[0]).toBe('HEK293');
    expect(names).toContain('HEK293T');
  });

  it('puts your own names first, marked as yours, and waits for two characters', () => {
    const [yours, listed] = knownNameSuggestions('cd4', ['CD4 BV421 Tregs']);
    expect(yours).toMatchObject({ name: 'CD4 BV421 Tregs', source: 'yours' });
    expect(listed?.source).toBe('list');
    expect(knownNameSuggestions('h', [])).toEqual([]);
  });

  it('marks a listed name you also used as yours, once', () => {
    const suggestions = knownNameSuggestions('hek2', ['HEK293T']);
    expect(suggestions.filter(suggestion => suggestion.name === 'HEK293T')).toEqual([
      { name: 'HEK293T', text: 'HEK293T', source: 'yours' },
    ]);
  });

  it('leaves out the name already typed, whatever its capitals', () => {
    expect(knownNameSuggestions('hela', []).map(suggestion => suggestion.name)).not.toContain(
      'HeLa'
    );
  });

  it('lists a name once, the first way it is spelled', () => {
    const yours = knownNameSuggestions('qx', ['Qx 700', 'QX 700', 'qx-700', 'Qx 800']).filter(
      suggestion => suggestion.source === 'yours'
    );
    expect(yours.map(suggestion => suggestion.name)).toEqual(['Qx 700', 'Qx 800']);
  });

  it('keeps up with typing however many names you have used', () => {
    const yours = Array.from({ length: 6000 }, (_, at) => `Reagent ${at}`);
    const timed = ['re', 'rea', 'reag'].map(typed => {
      const start = performance.now();
      knownNameSuggestions(typed, yours);
      return performance.now() - start;
    });
    expect(Math.min(...timed)).toBeLessThan(50);
  });

  it('offers the listed spelling of a mistyped word, keeping the rest of what was typed', () => {
    expect(knownNameSuggestions('dasatiniib 10 mM in DMSO', [])[0]).toEqual({
      name: 'dasatinib',
      text: 'dasatinib 10 mM in DMSO',
      source: 'spelling',
    });
    expect(knownNameSuggestions('dasatinib 10 mM', []).map(s => s.name)).not.toContain('dasatinib');
  });
});

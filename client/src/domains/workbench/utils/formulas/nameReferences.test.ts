import { readReference, referenceParts, referenceText, shownReferences } from './nameReferences';

describe('saved references', () => {
  it('keeps an id holding the characters a reference is written with', () => {
    const reference = { name: 'Raji | spare', id: 'run|1:{prep}%' };
    expect(readReference(referenceText(reference))).toEqual(reference);
  });

  it('keeps a name holding the characters a reference is written with, linked or not', () => {
    for (const reference of [
      { name: 'IL-2|IL-15' },
      { name: 'Mix {A}' },
      { name: '10% FBS %7C' },
      { name: 'Mix {A} | B', id: 'v1' },
    ]) {
      expect(referenceParts(`Add ${referenceText(reference)}.`)).toEqual([
        { kind: 'text', text: 'Add ' },
        { kind: 'reference', ...reference },
        { kind: 'text', text: '.' },
      ]);
    }
    expect(referenceText({ name: '10% FBS', id: 'm1' })).toBe('{10% FBS|m1}');
  });

  it('keeps a % it did not write itself as typed', () => {
    expect(referenceParts('Wash in {PBS | 2% FBS}')).toEqual([
      { kind: 'text', text: 'Wash in ' },
      { kind: 'reference', name: 'PBS', id: ' 2% FBS' },
    ]);
    expect(readReference('{Top|%41 100%}')).toEqual({ name: 'Top', id: '%41 100%' });
  });

  it('keeps an id that reads like its own escapes', () => {
    const reference = { name: 'Top', id: '%7C%25%7B%7D 2% |}{' };
    expect(readReference(referenceText(reference))).toEqual(reference);
  });

  it('reads plain text as a name still waiting', () => {
    expect(readReference(' 10 ')).toEqual({ name: '10' });
    expect(readReference('{Per well}')).toEqual({ name: 'Per well' });
  });

  it('splits text around its references and shows them by name', () => {
    const text = 'Add {Per well|v1} to {Plate}';
    expect(referenceParts(text)).toEqual([
      { kind: 'text', text: 'Add ' },
      { kind: 'reference', name: 'Per well', id: 'v1' },
      { kind: 'text', text: ' to ' },
      { kind: 'reference', name: 'Plate' },
    ]);
    expect(shownReferences(text)).toBe('Add Per well to Plate');
  });
});

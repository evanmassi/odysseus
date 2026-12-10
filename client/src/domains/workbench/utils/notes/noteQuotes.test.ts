import { EditorState, TextSelection } from 'prosemirror-state';

import { noteBodyOf, noteDocOf } from './noteDocument';
import { quoteInPlaceOf, typedQuoteAt } from './noteQuotes';

const stateAtEnd = (value: string) => {
  const doc = noteDocOf([{ kind: 'paragraph', runs: [{ kind: 'text', text: value }] }]);
  return EditorState.create({ doc, selection: TextSelection.atEnd(doc) });
};

describe('quoting a value in a note', () => {
  it('sees what is typed after a {', () => {
    expect(typedQuoteAt(stateAtEnd('Each well gets {Total w'))).toEqual({
      typed: 'Total w',
      from: 16,
    });
    expect(typedQuoteAt(stateAtEnd('No quote here'))).toBeUndefined();
    expect(typedQuoteAt(stateAtEnd('Closed {quote} after'))).toBeUndefined();
  });

  it('swaps the typed text for a live quote of the picked name', () => {
    const state = stateAtEnd('Each well gets {Total w');
    const quote = typedQuoteAt(state);
    if (!quote) throw new Error('no quote');
    const quoted = state.apply(quoteInPlaceOf(state, quote, { name: 'Total well vol.', id: 'v1' }));
    expect(noteBodyOf(quoted.doc)[0].runs).toEqual([
      { kind: 'text', text: 'Each well gets ' },
      { kind: 'reference', name: 'Total well vol.', id: 'v1' },
    ]);
  });
});

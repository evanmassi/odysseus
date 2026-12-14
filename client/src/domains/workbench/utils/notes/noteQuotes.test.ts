import { AllSelection, EditorState, TextSelection } from 'prosemirror-state';

import { noteBodyOf, noteDocOf } from './noteDocument';
import { quoteAtCaret, quoteInPlaceOf, typedQuoteAt } from './noteQuotes';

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

describe('a name picked from the insert list', () => {
  const NAME = { name: 'Total well vol.', id: 'v1' };
  const QUOTE = { kind: 'reference', ...NAME };
  const runsAfter = (state: EditorState) =>
    noteBodyOf(state.apply(quoteAtCaret(state, NAME)).doc).map(part => part.runs);
  const stateWith = (value: string, from: number, to = from) => {
    const { doc } = stateAtEnd(value);
    return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
  };

  it('is spaced from the words around it, without doubling a space', () => {
    expect(runsAfter(stateAtEnd('Add'))).toEqual([
      [{ kind: 'text', text: 'Add ' }, QUOTE, { kind: 'text', text: ' ' }],
    ]);
    expect(runsAfter(stateWith('Add  to wells', 5))).toEqual([
      [{ kind: 'text', text: 'Add ' }, QUOTE, { kind: 'text', text: ' to wells' }],
    ]);
    expect(runsAfter(EditorState.create({ doc: noteDocOf([]) }))).toEqual([
      [QUOTE, { kind: 'text', text: ' ' }],
    ]);
  });

  it('takes the place of what is selected, and leaves the caret after it', () => {
    const state = stateWith('Add plenty to wells', 5, 11);
    expect(runsAfter(state)).toEqual([
      [{ kind: 'text', text: 'Add ' }, QUOTE, { kind: 'text', text: ' to wells' }],
    ]);
    const next = state.apply(quoteAtCaret(state, NAME));
    expect(runsAfter(next)).toEqual([
      [
        { kind: 'text', text: 'Add ' },
        QUOTE,
        { kind: 'text', text: ' ' },
        QUOTE,
        { kind: 'text', text: ' to wells' },
      ],
    ]);
    const { doc } = state;
    const everything = EditorState.create({ doc, selection: new AllSelection(doc) });
    expect(runsAfter(everything)).toEqual([[QUOTE, { kind: 'text', text: ' ' }]]);
  });
});

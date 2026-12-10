import { EditorState, TextSelection } from 'prosemirror-state';

import { noteBodyOf, noteDocOf } from './noteDocument';
import { formatCommand, isFormatOn, type NoteFormat } from './noteFormatting';

import type { NotePart } from '@odysseus/shared-schemas';

const line = (value: string): NotePart => ({
  kind: 'paragraph',
  runs: [{ kind: 'text', text: value }],
});

function stateWith(body: NotePart[], from: number, to = from): EditorState {
  const doc = noteDocOf(body);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function apply(state: EditorState, format: NoteFormat): EditorState {
  let next = state;
  formatCommand(format)(state, transaction => {
    next = state.apply(transaction);
  });
  return next;
}

describe('the note formatting bar', () => {
  it('makes the selected words bold and shows bold as on', () => {
    const bolded = apply(stateWith([line('Rest overnight')], 6, 15), 'bold');
    expect(isFormatOn(bolded, 'bold')).toBe(true);
    expect(noteBodyOf(bolded.doc)[0].runs).toEqual([
      { kind: 'text', text: 'Rest ' },
      { kind: 'text', text: 'overnight', isBold: true },
    ]);
  });

  it('turns a line into a heading and back', () => {
    const heading = apply(stateWith([line('Purpose')], 2), 'heading');
    expect(noteBodyOf(heading.doc)[0].kind).toBe('heading');
    expect(noteBodyOf(apply(heading, 'heading').doc)[0].kind).toBe('paragraph');
  });

  it('starts a bulleted list, switches it to numbered, and ends it', () => {
    const bulleted = apply(stateWith([line('Thaw cells')], 2), 'bullet');
    expect(isFormatOn(bulleted, 'bullet')).toBe(true);
    const numbered = apply(bulleted, 'numbered');
    expect(noteBodyOf(numbered.doc)[0].kind).toBe('numbered');
    expect(noteBodyOf(apply(numbered, 'numbered').doc)[0].kind).toBe('paragraph');
  });
});

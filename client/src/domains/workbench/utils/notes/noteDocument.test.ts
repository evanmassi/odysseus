import { EditorState } from 'prosemirror-state';

import { noteBodyOf, noteDocOf, withNoteBody } from './noteDocument';
import { NOTE_NODES } from './noteSchema';

import type { NotePart } from '@odysseus/shared-schemas';

const text = (value: string) => ({ kind: 'text' as const, text: value });

const NOTE: NotePart[] = [
  { kind: 'heading', runs: [text('Before you start')] },
  {
    kind: 'paragraph',
    runs: [text('Rest the cells '), { kind: 'text', text: 'overnight', isBold: true }, text('.')],
  },
  {
    kind: 'bullet',
    runs: [text('Each well gets '), { kind: 'reference', name: 'Total well vol.', id: 'v1' }],
  },
  { kind: 'bullet', runs: [{ kind: 'text', text: 'Mix 5×', isItalic: true }] },
  { kind: 'numbered', runs: [text('Fill the edge with PBS.')] },
  { kind: 'paragraph', runs: [] },
  { kind: 'paragraph', runs: [text('Done.')] },
];

describe('a note in the editor', () => {
  it('comes back exactly as it was saved', () => {
    expect(noteBodyOf(noteDocOf(NOTE))).toEqual(NOTE);
  });

  it('puts bullets in a row into one list and starts a new list when the kind changes', () => {
    const doc = noteDocOf(NOTE);
    expect(doc.childCount).toBe(6);
    expect(doc.child(2).type).toBe(NOTE_NODES.bulletList);
    expect(doc.child(2).childCount).toBe(2);
    expect(doc.child(3).type).toBe(NOTE_NODES.numberedList);
  });

  it('nests items by their level and saves the levels back', () => {
    const nested: NotePart[] = [
      { kind: 'numbered', runs: [text('Thaw')] },
      { kind: 'bullet', runs: [text('37 °C bath')], level: 2 },
      { kind: 'bullet', runs: [text('2 min')], level: 3 },
      { kind: 'numbered', runs: [text('Spin')] },
    ];
    const doc = noteDocOf(nested);
    expect(doc.childCount).toBe(1);
    expect(doc.child(0).childCount).toBe(2);
    expect(doc.child(0).child(0).child(1).type).toBe(NOTE_NODES.bulletList);
    expect(noteBodyOf(doc)).toEqual(nested);
  });

  it('never skips a level', () => {
    const skipped: NotePart[] = [
      { kind: 'bullet', runs: [text('Top')] },
      { kind: 'bullet', runs: [text('Too deep')], level: 3 },
    ];
    expect(noteBodyOf(noteDocOf(skipped))[1].level).toBe(2);
  });

  it('takes in a changed body by replacing only what changed', () => {
    const nested: NotePart[] = [
      { kind: 'numbered', runs: [text('Thaw')] },
      { kind: 'bullet', runs: [text('37 °C bath')], level: 2 },
      { kind: 'bullet', runs: [text('2 min')], level: 3 },
    ];
    const state = EditorState.create({ doc: noteDocOf([...NOTE, ...nested]) });
    const changes: NotePart[][] = [
      NOTE.map(part => ({
        ...part,
        runs: part.runs.map(run =>
          run.kind === 'reference' ? { ...run, name: 'Well vol.' } : run
        ),
      })),
      NOTE.filter((_part, index) => index !== 3),
      [...NOTE, nested[0], { ...nested[1], kind: 'numbered' }],
      [...NOTE, nested[0], nested[2]],
      [],
    ];
    for (const body of changes) {
      expect(withNoteBody(state, body).doc.eq(noteDocOf(body))).toBe(true);
    }
    expect(withNoteBody(state, [...NOTE, ...nested])).toBe(state);
  });

  it('saves a note with no words as empty, so its empty look comes back', () => {
    expect(noteBodyOf(noteDocOf([]))).toEqual([]);
    expect(
      noteBodyOf(
        noteDocOf([
          { kind: 'paragraph', runs: [] },
          { kind: 'bullet', runs: [] },
        ])
      )
    ).toEqual([]);
  });
});

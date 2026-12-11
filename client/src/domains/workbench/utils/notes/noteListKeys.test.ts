import { EditorState, TextSelection, type Command } from 'prosemirror-state';

import { noteBodyOf, noteDocOf } from './noteDocument';
import { moveListItemIn, moveListItemOut, noteBackspace, noteDelete } from './noteListKeys';

import type { NotePart } from '@odysseus/shared-schemas';
import type { Node } from 'prosemirror-model';

const bullet = (value: string, level?: 2 | 3): NotePart => ({
  kind: 'bullet',
  runs: [{ kind: 'text', text: value }],
  ...(level && { level }),
});

function positionOf(doc: Node, value: string): number {
  let found = -1;
  doc.descendants((node, pos) => {
    if (found < 0 && node.isText && node.text?.includes(value)) {
      found = pos + node.text.indexOf(value);
    }
  });
  return found;
}

function pressAt(body: NotePart[], position: (doc: Node) => number, command: Command) {
  const doc = noteDocOf(body);
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, position(doc)) });
  let next = state;
  const isHandled = command(state, transaction => {
    next = state.apply(transaction);
  });
  const { $from } = next.selection;
  return {
    isHandled,
    body: noteBodyOf(next.doc),
    caretAfter: $from.parent.textContent.slice(0, $from.parentOffset),
  };
}

const press = (body: NotePart[], at: string, command: Command, offset = 1) =>
  pressAt(body, doc => positionOf(doc, at) + offset, command);

const levels = (body: NotePart[]) => body.map(part => part.level ?? 1);

describe('list keys in a note', () => {
  it('Tab moves an item in under the one above, up to three levels', () => {
    expect(levels(press([bullet('One'), bullet('Two')], 'Two', moveListItemIn).body)).toEqual([
      1, 2,
    ]);
    const deepest = [bullet('One'), bullet('Two', 2), bullet('Three', 3), bullet('Four', 3)];
    expect(levels(press(deepest, 'Four', moveListItemIn).body)).toEqual([1, 2, 3, 3]);
  });

  it('Tab leaves an item where it is when its own sub-items would go past three levels', () => {
    const nested = [bullet('A'), bullet('B'), bullet('C', 2), bullet('D', 3)];
    expect(levels(press(nested, 'B', moveListItemIn).body)).toEqual([1, 1, 2, 3]);
    const shallower = [bullet('A'), bullet('B'), bullet('C', 2)];
    expect(levels(press(shallower, 'B', moveListItemIn).body)).toEqual([1, 2, 3]);
  });

  it('Tab stays in the note even where it changes nothing', () => {
    const paragraph: NotePart = { kind: 'paragraph', runs: [{ kind: 'text', text: 'Plain' }] };
    expect(press([paragraph], 'Plain', moveListItemIn)).toMatchObject({
      isHandled: true,
      body: [paragraph],
    });
  });

  it('Shift+Tab moves an item out, but not past the first level', () => {
    expect(levels(press([bullet('One'), bullet('Two', 2)], 'Two', moveListItemOut).body)).toEqual([
      1, 1,
    ]);
    expect(levels(press([bullet('One')], 'One', moveListItemOut).body)).toEqual([1]);
  });

  it('Backspace at the start of an item takes it up a level, then back to a plain line', () => {
    expect(levels(press([bullet('One'), bullet('Two', 2)], 'Two', noteBackspace, 0).body)).toEqual([
      1, 1,
    ]);
    expect(press([bullet('One')], 'One', noteBackspace, 0).body[0].kind).toBe('paragraph');
    expect(press([bullet('One')], 'One', noteBackspace, 2).isHandled).toBe(false);
  });

  it('Backspace on the blank line after a list removes the line instead of making a new bullet', () => {
    const blank: NotePart = { kind: 'paragraph', runs: [] };
    const result = pressAt([bullet('One'), blank], doc => doc.content.size - 1, noteBackspace);
    expect(result.body).toEqual([bullet('One')]);
    expect(result.caretAfter).toBe('One');
  });

  it('Delete at the end of a list pulls the next line up into the last item', () => {
    const next: NotePart = { kind: 'paragraph', runs: [{ kind: 'text', text: 'Spin' }] };
    const result = press([bullet('One'), next], 'One', noteDelete, 3);
    expect(result.body).toEqual([bullet('OneSpin')]);
  });
});

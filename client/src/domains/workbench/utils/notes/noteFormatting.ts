import { setBlockType, toggleMark } from 'prosemirror-commands';
import { liftListItem, wrapInList } from 'prosemirror-schema-list';

import { NOTE_MARKS, NOTE_NODES, NOTE_LISTS, isNoteList } from './noteSchema';

import type { Node } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';

export type NoteFormat = 'bold' | 'italic' | 'heading' | 'bullet' | 'numbered';

const MARKS = { bold: NOTE_MARKS.bold, italic: NOTE_MARKS.italic };

function listAround(state: EditorState): { node: Node; pos: number } | undefined {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (isNoteList(node)) {
      return { node, pos: $from.before(depth) };
    }
  }
  return undefined;
}

export function isFormatOn(state: EditorState, format: NoteFormat): boolean {
  if (format === 'bold' || format === 'italic') {
    const mark = MARKS[format];
    const { from, to, empty, $from } = state.selection;
    return empty
      ? !!mark.isInSet(state.storedMarks ?? $from.marks())
      : state.doc.rangeHasMark(from, to, mark);
  }
  if (format === 'heading') return state.selection.$from.parent.type === NOTE_NODES.heading;
  return listAround(state)?.node.type === NOTE_LISTS[format];
}

export function formatCommand(format: NoteFormat): Command {
  if (format === 'bold' || format === 'italic') return toggleMark(MARKS[format]);
  if (format === 'heading') {
    return (state, dispatch) =>
      setBlockType(isFormatOn(state, 'heading') ? NOTE_NODES.paragraph : NOTE_NODES.heading)(
        state,
        dispatch
      );
  }
  const listType = NOTE_LISTS[format];
  return (state, dispatch) => {
    const list = listAround(state);
    if (!list) return wrapInList(listType)(state, dispatch);
    if (list.node.type === listType) return liftListItem(NOTE_NODES.listItem)(state, dispatch);
    dispatch?.(state.tr.setNodeMarkup(list.pos, listType));
    return true;
  };
}

import { chainCommands, joinTextblockBackward, joinTextblockForward } from 'prosemirror-commands';
import { liftListItem, sinkListItem } from 'prosemirror-schema-list';

import { NOTE_NODES } from './noteSchema';

import type { Command, EditorState } from 'prosemirror-state';

const MAX_LIST_LEVEL = 3;

function listLevelAt(state: EditorState): number {
  const { $from } = state.selection;
  let level = 0;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const { type } = $from.node(depth);
    if (type === NOTE_NODES.bulletList || type === NOTE_NODES.numberedList) level += 1;
  }
  return level;
}

export const moveListItemIn: Command = (state, dispatch) => {
  const level = listLevelAt(state);
  if (level > 0 && level < MAX_LIST_LEVEL) sinkListItem(NOTE_NODES.listItem)(state, dispatch);
  return true;
};

export const moveListItemOut: Command = (state, dispatch) => {
  if (listLevelAt(state) > 1) liftListItem(NOTE_NODES.listItem)(state, dispatch);
  return true;
};

const unlistAtItemStart: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const isAtItemStart =
    empty &&
    $from.parentOffset === 0 &&
    $from.depth > 1 &&
    $from.node(-1).type === NOTE_NODES.listItem &&
    $from.index(-1) === 0;
  return isAtItemStart && liftListItem(NOTE_NODES.listItem)(state, dispatch);
};

export const noteBackspace: Command = chainCommands(unlistAtItemStart, joinTextblockBackward);

export const noteDelete: Command = joinTextblockForward;

import { chainCommands, joinTextblockBackward, joinTextblockForward } from 'prosemirror-commands';
import { liftListItem, sinkListItem } from 'prosemirror-schema-list';

import { NOTE_NODES } from './noteSchema';

import type { Node, ResolvedPos } from 'prosemirror-model';
import type { Command } from 'prosemirror-state';

const MAX_LIST_LEVEL = 3;

const isList = (node: Node) =>
  node.type === NOTE_NODES.bulletList || node.type === NOTE_NODES.numberedList;

function listLevelAt($pos: ResolvedPos, depth = $pos.depth): number {
  let level = 0;
  for (let at = depth; at > 0; at -= 1) if (isList($pos.node(at))) level += 1;
  return level;
}

const deepestListIn = (nodes: readonly Node[]): number =>
  Math.max(0, ...nodes.map(node => deepestListIn(node.children) + (isList(node) ? 1 : 0)));

export const moveListItemIn: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const range = $from.blockRange($to, isList);
  const movedItems = range?.parent.children.slice(range.startIndex, range.endIndex) ?? [];
  if (range && listLevelAt($from, range.depth) + deepestListIn(movedItems) < MAX_LIST_LEVEL) {
    sinkListItem(NOTE_NODES.listItem)(state, dispatch);
  }
  return true;
};

export const moveListItemOut: Command = (state, dispatch) => {
  if (listLevelAt(state.selection.$from) > 1) liftListItem(NOTE_NODES.listItem)(state, dispatch);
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

import { TYPED_REFERENCE } from '../formulas/nameReferences';

import { NOTE_NODES } from './noteSchema';

import type { NameReference } from '../formulas/nameReferences';
import type { Node } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';

const LEAF_STAND_IN = '￼';

const quoteOf = ({ name, id = '' }: NameReference): Node =>
  NOTE_NODES.reference.create({ name, id });

const textIn = (block: Node, from: number, to: number): string =>
  block.isTextblock
    ? block.textBetween(
        Math.max(0, from),
        Math.min(block.content.size, to),
        undefined,
        LEAF_STAND_IN
      )
    : '';

export interface TypedQuote {
  typed: string;
  from: number;
}

export function typedQuoteAt(state: EditorState): TypedQuote | undefined {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock) return undefined;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, LEAF_STAND_IN);
  const match = TYPED_REFERENCE.exec(before);
  return match ? { typed: match[1], from: $from.pos - match[0].length } : undefined;
}

export function quoteInPlaceOf(
  state: EditorState,
  quote: TypedQuote,
  reference: NameReference
): Transaction {
  return state.tr.replaceWith(quote.from, state.selection.from, quoteOf(reference));
}

export function quoteAtCaret(state: EditorState, reference: NameReference): Transaction {
  const { $from, $to } = state.selection;
  const before = textIn($from.parent, $from.parentOffset - 1, $from.parentOffset);
  const after = textIn($to.parent, $to.parentOffset, $to.parentOffset + 1);
  const { tr } = state;
  if (before.trim()) tr.insertText(' ');
  tr.replaceSelectionWith(quoteOf(reference), false);
  return !after || after.trim() ? tr.insertText(' ') : tr;
}

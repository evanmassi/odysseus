import { TYPED_REFERENCE } from '../formulas/nameReferences';

import { NOTE_NODES } from './noteSchema';

import type { NameReference } from '../formulas/nameReferences';
import type { EditorState, Transaction } from 'prosemirror-state';

const LEAF_STAND_IN = '￼';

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
  const node = NOTE_NODES.reference.create({ name: reference.name, id: reference.id ?? '' });
  return state.tr.replaceWith(quote.from, state.selection.from, node);
}

import { DOMSerializer, type Node } from 'prosemirror-model';

import { describeName } from '../formulas/nameDisplay';

import { noteSchema, quotedReference, quoteElement } from './noteSchema';

import type { SolvedBoard } from '../formulas/boardCalculation';
import type { EditorProps } from 'prosemirror-view';

type NoteClipboardProps = Pick<EditorProps, 'clipboardSerializer' | 'clipboardTextSerializer'>;

export function noteClipboardProps(currentBoard: () => SolvedBoard): NoteClipboardProps {
  const shownText = (quote: Node) => describeName(currentBoard(), quotedReference(quote)).text;
  return {
    clipboardSerializer: new DOMSerializer(
      {
        ...DOMSerializer.nodesFromSchema(noteSchema),
        reference: quote => quoteElement(quote, shownText(quote)),
      },
      DOMSerializer.marksFromSchema(noteSchema)
    ),
    clipboardTextSerializer: ({ content }) =>
      content.textBetween(0, content.size, '\n\n', shownText),
  };
}

import { describeName } from '../../../utils/formulas/nameDisplay';
import {
  REFERENCE_ATTRIBUTE,
  referenceBody,
  type NameReference,
} from '../../../utils/formulas/nameReferences';

import { quoteToneClass } from './quoteToneClass';

import type { SolvedBoard } from '../../../utils/formulas/boardCalculation';

const QUOTE = 'cursor-default select-all border-b border-dotted border-primary/70';

export function quoteNode(reference: NameReference, board: SolvedBoard): HTMLSpanElement {
  const display = describeName(board, reference);
  const node = document.createElement('span');
  node.className = `${QUOTE} ${quoteToneClass(display)}`;
  node.contentEditable = 'false';
  node.setAttribute(REFERENCE_ATTRIBUTE, referenceBody(reference));
  node.title = reference.name;
  node.textContent = display.text;
  return node;
}

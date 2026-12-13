import { describeName, isGoneName, type NameDisplay } from '../formulas/nameDisplay';
import { referenceParts } from '../formulas/nameReferences';

import type { SolvedBoard } from '../formulas/boardCalculation';

export interface MarkedText {
  text: string;
  goneNames: readonly NameDisplay[];
}

// PITFALL: symbols pasted from Word arrive at U+F000 and up, so the marks stay below them.
const FIRST_MARK = 0xe000;
const MARK = /([\uE000-\uEFFF])/;

export const hasGoneName = (text: string): boolean => MARK.test(text);

export function markGoneNames(template: string, board: SolvedBoard): MarkedText {
  const goneNames: NameDisplay[] = [];
  const pieces = referenceParts(template).map(part => {
    if (part.kind === 'text') return part.text;
    const display = describeName(board, part);
    return isGoneName(display)
      ? String.fromCharCode(FIRST_MARK + goneNames.push(display) - 1)
      : display.text;
  });
  return { text: pieces.join('').trim(), goneNames };
}

export const splitGoneNames = ({ text, goneNames }: MarkedText): Array<string | NameDisplay> =>
  text
    .split(MARK)
    .filter(Boolean)
    .map(piece => goneNames[piece.charCodeAt(0) - FIRST_MARK] ?? piece);

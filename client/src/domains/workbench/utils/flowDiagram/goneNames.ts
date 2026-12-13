import { isGoneName, type NameDisplay } from '../formulas/nameDisplay';
import { templateText } from '../steps/stepTemplate';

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
  const text = templateText(template, board, display =>
    isGoneName(display)
      ? String.fromCharCode(FIRST_MARK + goneNames.push(display) - 1)
      : display.text
  );
  return { text: text.trim(), goneNames };
}

export const splitGoneNames = ({ text, goneNames }: MarkedText): Array<string | NameDisplay> =>
  text
    .split(MARK)
    .filter(Boolean)
    .map(piece => goneNames[piece.charCodeAt(0) - FIRST_MARK] ?? piece);

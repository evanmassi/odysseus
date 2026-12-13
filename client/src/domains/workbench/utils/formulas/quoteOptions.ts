import { matchesWordStarts } from './nameMatching';

import type { SolvedBoard } from './boardCalculation';

export interface QuoteOption {
  text: string;
  name?: string;
}

export const MAX_QUOTE_OPTIONS = 8;

export function quoteOptions(board: SolvedBoard, typed: string): QuoteOption[] {
  const [firstWord = ''] = typed.toLowerCase().split(/\s+/).filter(Boolean);
  const startsWithFirst = (name: string) => +name.toLowerCase().startsWith(firstWord);
  return [...board.names.values()]
    .map(entry => entry.name)
    .filter(name => matchesWordStarts(name, typed))
    .sort((a, b) => startsWithFirst(b) - startsWithFirst(a))
    .slice(0, MAX_QUOTE_OPTIONS)
    .map(name => ({ text: name, name }));
}

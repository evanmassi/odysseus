import { describeName } from '../formulas/nameDisplay';
import { referenceParts, type ReferencePart } from '../formulas/nameReferences';
import { findAmounts } from '../units/textAmounts';

import { stepVerbBase } from './stepVerbs';

import type { SolvedBoard } from '../formulas/boardCalculation';
import type { UnitKind } from '@odysseus/shared-schemas';

type TemplatePart = ReferencePart | { kind: 'blank'; label: string };

export type ProsePiece =
  | { kind: 'plain' | 'verb'; text: string }
  | { kind: 'quantity'; text: string; unitKind: UnitKind | undefined };

const BLANK_TOKEN = /‹([^›]*)›/;

const SENTENCE_LEAD = /(^\s*|[.;]\s+)([A-Za-z]+)/g;

const blankParts = (text: string): TemplatePart[] =>
  text.split(BLANK_TOKEN).flatMap((piece, index): TemplatePart[] => {
    if (index % 2) return [{ kind: 'blank', label: piece }];
    return piece ? [{ kind: 'text', text: piece }] : [];
  });

export const parseStepTemplate = (text: string): TemplatePart[] =>
  referenceParts(text).flatMap(part => (part.kind === 'text' ? blankParts(part.text) : [part]));

function verbPieces(text: string, isStepStart: boolean): ProsePiece[] {
  const pieces: ProsePiece[] = [];
  let consumed = 0;
  for (const match of text.matchAll(SENTENCE_LEAD)) {
    const [, lead, word] = match;
    if (!stepVerbBase(word) || !(lead.trim() || isStepStart)) continue;
    const start = (match.index ?? 0) + lead.length;
    if (start > consumed) pieces.push({ kind: 'plain', text: text.slice(consumed, start) });
    pieces.push({ kind: 'verb', text: word });
    consumed = start + word.length;
  }
  if (consumed < text.length) pieces.push({ kind: 'plain', text: text.slice(consumed) });
  return pieces;
}

export function splitProse(text: string, isStepStart: boolean): ProsePiece[] {
  const pieces: ProsePiece[] = [];
  let consumed = 0;
  for (const amount of findAmounts(text)) {
    if (amount.start > consumed) {
      pieces.push(...verbPieces(text.slice(consumed, amount.start), isStepStart && consumed === 0));
    }
    pieces.push({ kind: 'quantity', text: amount.text, unitKind: amount.kind });
    consumed = amount.end;
  }
  if (consumed < text.length) {
    pieces.push(...verbPieces(text.slice(consumed), isStepStart && consumed === 0));
  }
  return pieces;
}

export function templateText(text: string, board: SolvedBoard): string {
  return parseStepTemplate(text)
    .map(part => {
      if (part.kind === 'reference') return describeName(board, part).text;
      if (part.kind === 'blank') return `[${part.label}]`;
      return part.text;
    })
    .join('');
}

import { SET_ASIDE_IN_MATERIALS } from '../materials/materialLookup';
import { withPerLabwareKind } from '../terms/termLookup';
import { upperLead } from '../values/valueNames';

import {
  findReferenced,
  type BoardName,
  type CalculationResult,
  type SolvedBoard,
} from './boardCalculation';
import { displayValue } from './quantities';

import type { NameReference } from './nameReferences';

export interface NameDisplay {
  text: string;
  label: string;
  kind: BoardName['kind'] | 'missing';
  isSetAside: boolean;
}

export const isGoneName = ({ kind, isSetAside }: NameDisplay): boolean =>
  kind === 'missing' || isSetAside;

export const calculationAnswerText = (
  result: CalculationResult | undefined,
  name: string
): string => (result?.status === 'ok' ? withPerLabwareKind(result.output.text, name) : '?');

export function describeName(board: SolvedBoard, reference: NameReference): NameDisplay {
  const entry = findReferenced(board, reference);
  if (!entry) {
    const { name, id } = reference;
    const label = id === undefined ? 'not on this board' : 'was removed';
    return { text: name, label, kind: 'missing', isSetAside: false };
  }
  switch (entry.kind) {
    case 'item': {
      const isDropped = !!entry.isSetAside;
      const fullName = entry.shownName ? entry.name.trim() : '';
      return {
        text: entry.shownName ?? entry.name,
        label: isDropped
          ? upperLead(SET_ASIDE_IN_MATERIALS)
          : [fullName, entry.label].filter(Boolean).join(' · '),
        kind: 'item',
        isSetAside: isDropped,
      };
    }
    case 'value': {
      const isDropped = !!entry.isSetAside;
      return {
        text: withPerLabwareKind(displayValue(entry.value, entry.unit), entry.name),
        label: isDropped ? `${entry.name}, ${SET_ASIDE_IN_MATERIALS}` : entry.name,
        kind: 'value',
        isSetAside: isDropped,
      };
    }
    case 'count':
      return { text: String(entry.count), label: entry.name, kind: 'count', isSetAside: false };
    case 'calculation': {
      const result = board.results.get(entry.id);
      return {
        text: calculationAnswerText(result, entry.name),
        label: entry.name,
        kind: result?.status === 'ok' ? 'calculation' : 'missing',
        isSetAside: false,
      };
    }
  }
}

const isSameDisplay = (a: NameDisplay, b: NameDisplay) =>
  a.text === b.text && a.label === b.label && a.kind === b.kind && a.isSetAside === b.isSetAside;

export const readsNamesAlike = (
  references: readonly NameReference[],
  a: SolvedBoard,
  b: SolvedBoard
): boolean =>
  a === b ||
  references.every(reference =>
    isSameDisplay(describeName(a, reference), describeName(b, reference))
  );

import { boardKind } from '../../terms/savedTerms';
import { termOfName } from '../../terms/termLookup';
import { GENERAL } from '../../values/valueNames';
import { calculateBoard, type BoardName } from '../boardCalculation';

import type { MaterialItem } from '@odysseus/shared-schemas';

export const material = (name: string): MaterialItem => ({
  id: name,
  group: 'bio',
  type: 'Cell line',
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

const OWNER_KEYS: ReadonlySet<string> = new Set(['raji', 'medium']);

export const kindOf = (name: string, unit: string) => {
  const term = termOfName(name, unit, OWNER_KEYS);
  return boardKind(term, term?.of ?? GENERAL);
};

export const value = (name: string, amount = '1', unit = ''): BoardName => ({
  kind: 'value',
  id: name,
  name,
  value: amount,
  unit,
  kindOf: kindOf(name, unit),
});

export const raji = material('Raji');
export const board = calculateBoard([
  value('Raji per well', '10000', 'cells'),
  value('Raji count', '1e6', 'cells/mL'),
  value('Raji viability', '0.9'),
  value('Wells used', '96'),
  value('Overage', '10', '%'),
]);

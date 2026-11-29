import { describeName } from '../formulas/nameDisplay';

import { addNamedValue } from './valueEdits';
import { valueSourceOf, writeValueSource, type ValueSource } from './valueSources';

import type { BoardName, SolvedBoard } from '../formulas/boardCalculation';
import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export type SettingEdit =
  | { kind: 'source'; source: ValueSource }
  | { kind: 'new'; name: string; unit: string }
  | { kind: 'readOnly'; hint: string };

export interface Setting {
  value: string;
  unit: string;
  edit: SettingEdit;
}

const READ_ONLY_HINTS: Readonly<Record<BoardName['kind'], string>> = {
  calculation: 'Worked out in Calculations',
  value: 'Set on the card it comes from',
  count: 'Counted from the plate',
  item: 'Set on the card it comes from',
};

export function settingOf(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard,
  entry: BoardName | undefined,
  added: { name: string; unit: string }
): Setting {
  if (!entry) return { value: '', unit: added.unit, edit: { kind: 'new', ...added } };
  const source = valueSourceOf(protocol, entry.id);
  if (source && entry.kind === 'value') {
    return { value: entry.value, unit: entry.unit, edit: { kind: 'source', source } };
  }
  return {
    value: describeName(board, entry).text,
    unit: '',
    edit: { kind: 'readOnly', hint: READ_ONLY_HINTS[entry.kind] },
  };
}

export function writeSetting(
  draft: Protocol,
  edit: SettingEdit,
  value: string,
  material: MaterialItem | undefined,
  pageId: string
): void {
  if (edit.kind === 'source') writeValueSource(draft, edit.source, value);
  if (edit.kind !== 'new' || !value.trim()) return;
  addNamedValue(draft, { name: edit.name, value, unit: edit.unit }, material, pageId);
}

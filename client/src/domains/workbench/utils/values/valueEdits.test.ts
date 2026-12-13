import { produce } from 'immer';

import { CELL_COUNT_FIELDS, materialFields } from '../materials/materialCatalog';
import { blankProtocol } from '../protocolFile/blankProtocol';

import {
  addNamedValue,
  addRoutedValue,
  addSuggestedValue,
  addValueLines,
  addValueRow,
  linkedValueOf,
  materialsById,
  removeMaterialValue,
  removeValue,
  removeValueRow,
  renameValue,
  setValueAmount,
} from './valueEdits';

import type { Protocol } from '@odysseus/shared-schemas';

function protocolWithValues(): Protocol {
  const protocol = blankProtocol();
  protocol.materials.items = [
    {
      id: 'm1',
      group: 'bio',
      type: 'Cell line',
      name: 'HeLa',
      shownFields: ['total-cell-conc'],
      values: { count: '1e6' },
      units: {},
      customFields: [],
      fieldLabels: {},
      isSetAside: false,
      recipe: [],
    },
  ];
  return protocol;
}

describe('value edits', () => {
  it('adds typed lines and asks for the number of a single empty one', () => {
    let needsNumber: string | undefined;
    const after = produce(protocolWithValues(), draft => {
      needsNumber = addValueLines(draft, ['Replicates'], '');
    });
    expect(after.values.items).toEqual([
      { id: needsNumber, name: 'Replicates', value: '', unit: '' },
    ]);
  });

  it('writes a linked value, its label and its unit onto the material', () => {
    let itemId = '';
    const after = produce(protocolWithValues(), draft => {
      const valueRowId = addValueRow(draft, 'm1');
      itemId = addSuggestedValue(draft, valueRowId, {
        kind: 'field',
        materialField: 'total-cell-conc',
        label: 'Count',
      });
      setValueAmount(draft, itemId, '2e6');
      renameValue(draft, itemId, 'Seeding count');
    });
    const item = after.values.items.find(candidate => candidate.id === itemId);
    if (!item) throw new Error('missing value');
    expect(linkedValueOf(after.values, item, materialsById(after))).toMatchObject({
      value: '2e6',
      label: 'Seeding count',
      name: 'HeLa seeding count',
    });
  });

  it('takes a Materials number off its material and off its row, leaving other values', () => {
    const field = { materialField: 'total-cell-conc' };
    const after = produce(protocolWithValues(), draft => {
      const row = addValueRow(draft, 'm1');
      draft.values.items.push(
        { id: 'linked', row, ...field },
        { id: 'typed', row, name: 'Wells', value: '4', unit: '' },
        { id: 'elsewhere', row: 'other', ...field }
      );
      removeMaterialValue(draft, 'm1', CELL_COUNT_FIELDS.totalConcentration);
    });
    const ids = after.values.items.map(item => item.id);
    expect(ids).not.toContain('linked');
    expect(ids).toEqual(expect.arrayContaining(['typed', 'elsewhere']));
    expect(after.materials.items[0].shownFields).not.toContain('total-cell-conc');
  });

  it('renames a linked field for every material in its Materials column', () => {
    const before = produce(protocolWithValues(), draft => {
      const [hela] = draft.materials.items;
      draft.materials.items.push(
        { ...hela, id: 'm2', name: 'Jurkat' },
        { ...hela, id: 'm3', group: 'chem', type: 'Drug or inhibitor', name: 'Drug X' }
      );
    });
    const after = produce(before, draft => {
      const valueRowId = addValueRow(draft, 'm1');
      const itemId = addSuggestedValue(draft, valueRowId, {
        kind: 'field',
        materialField: 'total-cell-conc',
        label: 'Count',
      });
      renameValue(draft, itemId, 'Seeding count');
    });
    expect(after.materials.items.map(item => item.fieldLabels['total-cell-conc'])).toEqual([
      'Seeding count',
      'Seeding count',
      undefined,
    ]);
  });

  it('removes one value and leaves the others in order', () => {
    const before = produce(protocolWithValues(), draft => {
      addValueLines(draft, ['A 1', 'B 2', 'C 3'], '');
    });
    const middle = before.values.items[1].id;
    const without = produce(before, draft => removeValue(draft, middle));
    expect(without.values.items.map(item => ('name' in item ? item.name : ''))).toEqual(['A', 'C']);
  });

  it('removes a whole row with its values', () => {
    let valueRowId = '';
    const withValueRow = produce(protocolWithValues(), draft => {
      valueRowId = addValueRow(draft, undefined);
      addValueLines(draft, ['Volume 5 mL'], valueRowId);
    });
    const without = produce(withValueRow, draft => removeValueRow(draft, valueRowId));
    expect(without.values.items).toEqual([]);
    expect(without.values.rows.map(row => row.id)).not.toContain(valueRowId);
  });

  it('brings a field hidden in Materials back to its row instead of linking it twice', () => {
    const count = { kind: 'field', materialField: 'total-cell-conc', label: 'Count' } as const;
    const ids: string[] = [];
    const after = produce(protocolWithValues(), draft => {
      const valueRowId = addValueRow(draft, 'm1');
      const [hela] = draft.materials.items;
      ids.push(addSuggestedValue(draft, valueRowId, count));
      hela.shownFields = [];
      ids.push(addSuggestedValue(draft, valueRowId, count));
      hela.shownFields = [];
      const field = materialFields(hela).find(definition => definition.key === 'total-cell-conc');
      if (!field) throw new Error('missing field');
      const routed = addRoutedValue(draft, {
        line: { name: 'HeLa count', value: '2e6', unit: 'cells/mL' },
        destination: { kind: 'field', materialId: 'm1', field, current: '' },
        fullName: 'HeLa count',
      });
      if (routed) ids.push(routed);
    });
    expect(new Set(ids).size).toBe(1);
    expect(after.values.items).toHaveLength(1);
    expect(after.materials.items[0].shownFields).toContain('total-cell-conc');
  });

  it('adds a name a calculation needs as a value under its material', () => {
    const before = protocolWithValues();
    const material = materialsById(before).get('m1');
    const after = produce(before, draft =>
      addNamedValue(
        draft,
        { name: 'HeLa per well', value: '', unit: '' },
        material,
        draft.pages[0].id
      )
    );
    expect(after.values.rows).toEqual([{ id: expect.any(String), materialId: 'm1' }]);
    expect(after.values.items).toEqual([
      {
        id: expect.any(String),
        name: 'Per well',
        value: '',
        unit: '',
        row: after.values.rows[0].id,
      },
    ]);
  });
});

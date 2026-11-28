import { materialFields } from './materialCatalog';
import {
  applyMaterialType,
  copyMaterialField,
  findAlreadyListed,
  groupStartingFields,
  materialColumns,
  materialFromGuess,
  materialText,
  mergeMaterialInto,
  writeMaterialField,
} from './materialItems';
import { EMPTY_LAB_MEMORY, type RememberedMaterial } from './materialMemory';

import type { MaterialGuess } from './materialGuesser';
import type { MaterialItem } from '@odysseus/shared-schemas';

const guessOf = (overrides: Partial<MaterialGuess>): MaterialGuess => ({
  group: 'chem',
  type: 'Chemical',
  name: 'Thing',
  values: {},
  why: '',
  source: 'list',
  ...overrides,
});

const make = (
  overrides: Partial<MaterialGuess> = {},
  memory: Record<string, RememberedMaterial> = {}
) => materialFromGuess(guessOf(overrides), { ...EMPTY_LAB_MEMORY, materials: memory });

const fieldOf = (item: MaterialItem, key: string) => {
  const definition = materialFields(item).find(candidate => candidate.key === key);
  if (!definition) throw new Error(`no field ${key}`);
  return definition;
};

describe('materialFromGuess', () => {
  it('shows the default fields for the type', () => {
    expect(make().shownFields).toEqual(['source', 'catalog', 'lot']);
    expect(make({ group: 'equip', type: 'Instrument' }).shownFields).toEqual(['model']);
    expect(make({ group: 'ab', type: 'Antibody' }).shownFields).toEqual([
      'source',
      'catalog',
      'lot',
      'isotype',
    ]);
    expect(make({ group: 'soft', type: 'Dataset' }).shownFields).toEqual([
      'repository',
      'accession-number',
    ]);
  });

  it('keeps guessed values only for fields the type has and choices it allows', () => {
    const item = make({
      group: 'supplies',
      type: 'Plate',
      values: { format: '96-well', color: 'Purple', nonsense: 'x' },
    });
    expect(item.values).toEqual({ format: '96-well' });
    expect(item.shownFields).toContain('format');
  });

  it('places a dilution into the antibody amount with its unit', () => {
    const item = make({ group: 'ab', type: 'Antibody', amount: { value: '200', unit: '1:N' } });
    expect(item.values['amount']).toBe('200');
    expect(item.units['amount']).toBe('1:N');
    expect(item.shownFields).toContain('amount');
  });

  it('puts a millimolar amount into the stock concentration first', () => {
    const item = make({
      group: 'chem',
      type: 'Drug or inhibitor',
      amount: { value: '10', unit: 'mM' },
    });
    expect(item.values['stock-concentration']).toBe('10');
    expect(item.units['stock-concentration']).toBe('mM');
  });

  it('recalls remembered values, units, custom fields and shown fields of the same type', () => {
    const remembered: RememberedMaterial = {
      group: 'chem',
      type: 'Chemical',
      values: { source: 'Sigma', grade: 'ACS' },
      units: {},
      customFields: [
        {
          key: 'custom-shelf',
          label: 'Shelf',
          kind: 'text',
          scope: 'protocol',
          unit: '',
          options: [],
        },
      ],
      shownFields: ['grade', 'custom-shelf'],
    };
    const item = make({ name: 'NaCl', values: {} }, { nacl: remembered });
    expect(item.values).toMatchObject({ source: 'Sigma', grade: 'ACS' });
    expect(item.customFields.map(field => field.key)).toEqual(['custom-shelf']);
    expect(item.shownFields).toEqual(expect.arrayContaining(['source', 'grade', 'custom-shelf']));
  });

  it('ignores a remembered material filed under another type', () => {
    const remembered: RememberedMaterial = {
      group: 'media',
      type: 'Buffer',
      values: { source: 'Gibco' },
      units: {},
      customFields: [],
      shownFields: [],
    };
    expect(make({ name: 'PBS' }, { pbs: remembered }).values).toEqual({});
  });
});

describe('writeMaterialField', () => {
  it('borrows a field the item lacks once it has a value, and shows it', () => {
    const tcells = make({ group: 'bio', type: 'Primary cells', name: 'T cells' });
    const raji = make({ group: 'bio', type: 'Cell line', name: 'Raji' });
    const modification = fieldOf(raji, 'genetic-modification');
    writeMaterialField(tcells, modification, '');
    expect(tcells.customFields).toEqual([]);
    writeMaterialField(tcells, modification, 'CAR');
    expect(tcells.customFields.map(field => field.key)).toEqual(['genetic-modification']);
    expect(tcells.shownFields).toContain('genetic-modification');
  });

  it('shows the made-on field once a recipe is written', () => {
    const medium = make({ group: 'media', type: 'Medium', name: 'Complete RPMI' });
    writeMaterialField(medium, fieldOf(medium, 'recipe-note'), 'RPMI + 10% FBS');
    expect(medium.shownFields).toContain('made-on');
  });
});

describe('pinned starting fields', () => {
  const pinned = (startingFields: Record<string, string[]>, fields = {}) => ({
    ...EMPTY_LAB_MEMORY,
    startingFields,
    fields,
  });
  const newOf = (type: string, memory: ReturnType<typeof pinned>) =>
    materialFromGuess(guessOf({ group: 'ab', type, name: type }), memory);

  it('starts a group from the built-in defaults of all its types until something is pinned', () => {
    expect(groupStartingFields(EMPTY_LAB_MEMORY, 'ab')).toEqual([
      'source',
      'catalog',
      'lot',
      'isotype',
    ]);
  });

  it('starts new materials with the pinned fields their type has', () => {
    const memory = pinned({ ab: ['source', 'clone', 'isotype'] });
    expect(newOf('Antibody', memory).shownFields).toEqual(['source', 'clone', 'isotype']);
    expect(newOf('Isotype control', memory).shownFields).toEqual(['source', 'isotype']);
  });

  it('brings a pinned field of your own along with its definition', () => {
    const own = {
      key: 'fc-block',
      label: 'Fc block',
      kind: 'text' as const,
      scope: 'protocol' as const,
      unit: '',
      options: [],
    };
    const item = newOf('Antibody', pinned({ ab: ['fc-block'] }, { 'ab|Antibody': [own] }));
    expect(item.shownFields).toEqual(['fc-block']);
    expect(item.customFields).toEqual([own]);
  });
});

describe('applyMaterialKind', () => {
  it('adds the new type defaults and drops fields the new type does not have', () => {
    const item = make({ group: 'supplies', type: 'Plate', values: { format: '96-well' } });
    applyMaterialType(item, 'equip', 'Instrument', EMPTY_LAB_MEMORY);
    expect(item.shownFields).toEqual(['model']);
    expect(item).toMatchObject({ group: 'equip', type: 'Instrument' });
  });
});

describe('copyMaterialField and mergeMaterialInto', () => {
  it('fills down a value with its unit, borrowing the field if needed', () => {
    const source = make({
      group: 'ab',
      type: 'Antibody',
      name: 'CD4',
      amount: { value: '5', unit: 'µL' },
    });
    const target = make({ group: 'ab', type: 'Beads', name: 'Comp beads' });
    expect(copyMaterialField(target, source, 'amount')).toBe(true);
    expect(target.values['amount']).toBe('5');
    expect(target.units['amount']).toBe('µL');
    expect(target.customFields.map(field => field.key)).toEqual(['amount']);
    expect(copyMaterialField(target, source, 'missing')).toBe(false);
  });

  it('merges only into blank fields', () => {
    const target = make({ name: 'DMSO', values: {} });
    target.values['source'] = 'Sigma';
    const source = make({ name: 'DMSO' });
    source.values['source'] = 'Fisher';
    source.values['catalog'] = 'D2650';
    mergeMaterialInto(target, source);
    expect(target.values).toMatchObject({ source: 'Sigma', catalog: 'D2650' });
  });
});

describe('findAlreadyListed', () => {
  it('matches names loosely unless the name was kept twice on purpose', () => {
    const existing = make({ name: 'IFN-γ' });
    const typed = make({ name: 'ifng' });
    expect(findAlreadyListed([existing], typed, [])?.id).toBe(existing.id);
    expect(findAlreadyListed([existing], typed, ['ifng'])).toBeUndefined();
    expect(findAlreadyListed([existing], existing, [])).toBeUndefined();
  });
});

describe('materialText and materialColumns', () => {
  it('formats numbers with their unit and leaves text alone', () => {
    const item = make({ group: 'ab', type: 'Antibody', amount: { value: '200', unit: '1:N' } });
    expect(materialText(item, fieldOf(item, 'amount'))).toBe('1:200');
    const perTest = make({ group: 'ab', type: 'Antibody', amount: { value: '2', unit: 'µL' } });
    expect(materialText(perTest, fieldOf(perTest, 'amount'))).toBe('2 µL per test');
    expect(materialText(item, fieldOf(item, 'source'))).toBe('');
    item.values['catalog'] = '100000';
    item.values['lot'] = '20241105';
    expect(materialText(item, fieldOf(item, 'catalog'))).toBe('100000');
    expect(materialText(item, fieldOf(item, 'lot'))).toBe('20241105');
  });

  it('takes a stock in cells per mL, like heat-killed yeast at 1e9 cells/mL', () => {
    const item = make({ group: 'ab', type: 'Antibody' });
    const stock = fieldOf(item, 'stock-concentration');
    expect(stock.units).toContain('cells/mL');
    writeMaterialField(item, stock, '1e9');
    item.units['stock-concentration'] = 'cells/mL';
    expect(materialText(item, stock)).toBe('1.00E+9 cells/mL');
  });

  it('collects each shown field once, in first-seen order', () => {
    const a = make({ group: 'supplies', type: 'Plate', values: { format: '96-well' } });
    const b = make({ group: 'supplies', type: 'Tips' });
    b.shownFields.push('volume');
    expect(materialColumns([a, b]).map(column => column.key)).toEqual([
      'source',
      'catalog',
      'lot',
      'format',
      'volume',
    ]);
  });
});

describe('staining reagent amounts', () => {
  it('lets an Fc block, a dye or a multimer take a dilution, a per-test volume or a final conc.', () => {
    for (const [type, defaultUnit] of [
      ['Fc block', 'µL'],
      ['Dye', '1:N'],
      ['Multimer', '1:N'],
    ]) {
      const amount = fieldOf(make({ group: 'ab', type }), 'amount');
      expect(amount.units).toEqual(['µL', '1:N', 'µg/mL', 'ng/mL']);
      expect(amount.defaultUnit).toBe(defaultUnit);
    }
  });
});

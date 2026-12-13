import { blankProtocol } from '../protocolFile/blankProtocol';

import { materialFields } from './materialCatalog';
import {
  applyMaterialType,
  copyMaterialField,
  ensureMaterial,
  findAlreadyListed,
  groupStartingFields,
  withDefaultStartingFields,
  materialColumns,
  materialCreator,
  materialFromGuess,
  materialFromName,
  materialText,
  mergeMaterialInto,
  writeMaterialField,
} from './materialItems';
import { EMPTY_LAB_MEMORY, materialKnowledge } from './materialMemory';

import type { MaterialGuess } from './materialGuesser';
import type { RememberedMaterial, MaterialItem } from '@odysseus/shared-schemas';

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
  it('shows the starting fields for the type, Short name first', () => {
    expect(make().shownFields).toEqual([
      'short-name',
      'cas-number',
      'molecular-weight',
      'stock-concentration',
      'purity',
      'hazard',
      'source',
      'catalog',
      'lot',
    ]);
    expect(make({ group: 'equip', type: 'Instrument' }).shownFields).toEqual([
      'short-name',
      'model',
    ]);
    expect(make({ group: 'ab', type: 'Antibody' }).shownFields).toEqual([
      'short-name',
      'target',
      'clone',
      'conjugate',
      'isotype',
      'laser',
      'amount',
      'stock-concentration',
      'source',
      'catalog',
      'lot',
      'molecular-weight',
    ]);
    expect(make({ group: 'soft', type: 'Dataset' }).shownFields).toEqual([
      'short-name',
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
          scope: 'material',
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

  it('leaves out a remembered lot’s N/A when that lot is entered again', () => {
    const memory = {
      ...EMPTY_LAB_MEMORY,
      instances: {
        nacl: [
          {
            name: 'B123',
            values: { lot: 'B123', expires: 'N/A', 'stock-concentration': '10' },
            units: { 'stock-concentration': 'mM' },
          },
        ],
      },
    };
    const item = materialFromGuess(guessOf({ name: 'NaCl', values: { lot: 'B123' } }), memory);
    expect(item.values).toEqual({ lot: 'B123', 'stock-concentration': '10' });
    expect(item.shownFields).not.toContain('expires');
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

  it('leaves Made on hidden when a recipe is written', () => {
    const medium = make({ group: 'media', type: 'Medium', name: 'Complete RPMI' });
    writeMaterialField(medium, fieldOf(medium, 'recipe-note'), 'RPMI + 10% FBS');
    expect(medium.shownFields).toContain('recipe-note');
    expect(medium.shownFields).not.toContain('made-on');
  });

  it('keeps showing a value in a field its type no longer offers', () => {
    const antibody = make({ group: 'ab', type: 'Antibody', name: 'CD4' });
    antibody.values['made-on'] = '2026-11-01';
    antibody.shownFields.push('made-on');
    expect(materialColumns([antibody]).map(column => column.key)).toContain('made-on');
    antibody.values['made-on'] = '';
    expect(materialFields(antibody).map(field => field.key)).not.toContain('made-on');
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
      'short-name',
      'target',
      'clone',
      'conjugate',
      'isotype',
      'laser',
      'amount',
      'stock-concentration',
      'source',
      'catalog',
      'lot',
      'molecular-weight',
      'target-species-and-isotype',
      'matched-antibody',
      'fixable',
      'specificity',
      'species',
      'purpose',
      'captures',
    ]);
  });

  it('adds the built-in defaults to fields pinned before, keeping the pins', () => {
    const upgraded = withDefaultStartingFields({ chem: ['notes'] });
    expect(upgraded['chem'][0]).toBe('notes');
    expect(upgraded['chem']).toEqual(expect.arrayContaining(['short-name', 'cas-number', 'lot']));
  });

  it('starts new materials with the pinned fields their type has', () => {
    const memory = pinned({ ab: ['source', 'clone', 'isotype'] });
    expect(newOf('Antibody', memory).shownFields).toEqual(['source', 'clone', 'isotype']);
    expect(newOf('Isotype control', memory).shownFields).toEqual(['source', 'clone', 'isotype']);
  });

  it('brings a pinned field of your own along with its definition', () => {
    const own = {
      key: 'fc-block',
      label: 'Fc block',
      kind: 'text' as const,
      scope: 'material' as const,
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
    expect(item.shownFields).toEqual(['short-name', 'model']);
    expect(materialFields(item).map(field => field.key)).not.toContain('format');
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

describe('ensureMaterial with an amount typed after the name', () => {
  const typeInto = (stock: string) => {
    const protocol = blankProtocol();
    const listed = make({ name: 'Drug X', group: 'chem', type: 'Drug or inhibitor' });
    listed.values['stock-concentration'] = stock;
    if (stock) listed.units['stock-concentration'] = 'mM';
    protocol.materials.items.push(listed);
    const known = materialKnowledge(EMPTY_LAB_MEMORY, protocol);
    const found = ensureMaterial(
      protocol,
      'Drug X 1 mM',
      materialCreator(protocol, known, EMPTY_LAB_MEMORY),
      protocol.pages[0].id
    );
    return { protocol, listed, found };
  };

  it('uses the listed material and fills its empty stock', () => {
    const { protocol, listed, found } = typeInto('');
    expect(protocol.materials.items.map(item => item.name)).toEqual(['Drug X']);
    expect(found.id).toBe(listed.id);
    expect(found.values['stock-concentration']).toBe('1');
  });

  it('keeps a stock the listed material already has', () => {
    const { protocol, found } = typeInto('10');
    expect(protocol.materials.items).toHaveLength(1);
    expect(found.values['stock-concentration']).toBe('10');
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

  it('collects each shown field once, in the group’s ranked order', () => {
    const tips = make({ group: 'supplies', type: 'Tips' });
    const plate = make({ group: 'supplies', type: 'Plate', values: { format: '96-well' } });
    expect(materialColumns([tips, plate]).map(column => column.key)).toEqual([
      'short-name',
      'format',
      'surface',
      'color',
      'bottom',
      'volume',
      'filtered',
      'source',
      'catalog',
      'lot',
    ]);
  });

  it('follows the order of the type most of the table holds', () => {
    const drug = make({ group: 'chem', type: 'Drug or inhibitor', name: 'dasatinib' });
    const solvent = make({ group: 'chem', type: 'Solvent', name: 'DMSO' });
    const keys = materialColumns([drug, solvent, { ...drug, id: 'drug-2' }]).map(c => c.key);
    expect(keys.slice(0, 6)).toEqual([
      'short-name',
      'target',
      'stock-concentration',
      'vehicle',
      'final-concentration',
      'molecular-weight',
    ]);
  });

  it('ranks an antibody table by the antibody’s order, other types slotted in', () => {
    const antibody = make({ group: 'ab', type: 'Antibody', name: 'CD4' });
    const dye = make({ group: 'ab', type: 'Dye', name: 'Zombie NIR' });
    const keys = materialColumns([dye, antibody]).map(column => column.key);
    expect(keys.slice(0, 5)).toEqual(['short-name', 'target', 'clone', 'conjugate', 'isotype']);
    expect(keys.indexOf('fixable')).toBe(keys.indexOf('laser') + 1);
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

describe('details taken out of a typed name', () => {
  const known = materialKnowledge(EMPTY_LAB_MEMORY, blankProtocol());
  const fromText = (text: string) => materialFromName(text, known, EMPTY_LAB_MEMORY);
  const shownLabels = (item: MaterialItem) => materialColumns([item]).map(column => column.label);

  it('keeps an RRID typed for software in an RRID field of its own', () => {
    const flowJo = fromText('FlowJo RRID:SCR_008520');
    expect([flowJo.type, flowJo.name, flowJo.values['rrid']]).toEqual([
      'Software',
      'FlowJo',
      'SCR_008520',
    ]);
    expect(shownLabels(flowJo)).toContain('RRID');
  });

  it('keeps a CAS number typed for an enzyme or a dye', () => {
    const trypsin = fromText('Trypsin-EDTA CAS 9002-07-7');
    const dapi = fromText('DAPI CAS 28718-90-3');
    expect([trypsin.type, trypsin.values['cas-number']]).toEqual(['Enzyme', '9002-07-7']);
    expect([dapi.type, dapi.values['cas-number']]).toEqual(['Dye', '28718-90-3']);
    expect(shownLabels(dapi)).toContain('CAS number');
  });

  it('keeps the conjugate of a dye', () => {
    const phalloidin = fromText('Phalloidin Alexa Fluor 488');
    expect([phalloidin.type, phalloidin.values['conjugate']]).toEqual(['Dye', 'Alexa Fluor 488']);
    expect(shownLabels(phalloidin)).toContain('Conjugate');
  });

  it('takes a catalog # out of an instrument’s name and keeps it, with the maker', () => {
    const cytometer = fromText('BD FACSymphony A5 cat# 12345');
    expect([cytometer.type, cytometer.name, cytometer.values['catalog']]).toEqual([
      'Instrument',
      'BD FACSymphony A5',
      '12345',
    ]);
    expect(shownLabels(cytometer)).toContain('Catalog #');
  });
});

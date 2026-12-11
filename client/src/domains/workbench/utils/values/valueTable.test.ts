import { indicatorColorOf } from '@odysseus/shared-schemas';
import { replaceEqualDeep } from '@tanstack/react-query';
import { produce } from 'immer';

import { calculateBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { DILUTION_FACTOR_NOTATION } from '../formulas/quantities';
import { linkPlateNames } from '../materials/renameFollowing';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { materialsById } from './valueEdits';
import { fillTargets } from './valueFill';
import { valueNeeds } from './valueNeeds';
import { isCellCountSource, writeValueSource } from './valueSources';
import { buildValueTable, cellSource, type ValueCell, type ValueTableGroup } from './valueTable';

import type {
  MaterialItem,
  PlateLine,
  Protocol,
  ProtocolValues,
  PlateMap,
} from '@odysseus/shared-schemas';

const material = (
  id: string,
  name: string,
  group: string,
  type: string,
  values: Record<string, string> = {},
  units: Record<string, string> = {}
): MaterialItem => ({
  id,
  group,
  type,
  name,
  shownFields: Object.keys(values),
  values,
  units,
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

const MATERIALS = [
  material('m-plate', 'Assay plate', 'supplies', 'Plate'),
  material(
    'm-drug',
    'Drug X',
    'chem',
    'Drug or inhibitor',
    { 'stock-concentration': '10' },
    { 'stock-concentration': 'mM' }
  ),
  material('m-dmso', 'DMSO', 'chem', 'Solvent'),
  material('m-raji', 'Raji', 'bio', 'Cell line'),
  material('m-jurkat', 'Jurkat', 'bio', 'Cell line'),
  material('m-tcells', 'T cells', 'bio', 'Primary cells'),
];

const line = (id: string, texts: string[]): PlateLine => ({
  id,
  name: '',
  role: 'auto',
  values: texts.map(text => ({ id: text, text, color: `#${text.length}${text.length}0000` })),
});

const plateMap = (id: string, title: string, content: Partial<PlateMap>): PlateMap => ({
  id,
  title,
  plates: [{ id: 'p', labware: '96', name: '' }],
  otherLabware: [],
  lines: [],
  samples: {},
  seriesDirections: {},
  amountNames: {},
  stain: {},
  stainedIn: {},
  ...content,
});

const killingPlate = plateMap('map', 'Assay plate map', {
  lines: [line('drug', ['Drug X', 'DMSO', 'Targets only']), line('cells', ['Raji'])],
  samples: {
    'p:A1': {
      drug: { valueId: 'Drug X', seriesId: 's', seriesPoint: 0 },
      cells: { valueId: 'Raji' },
    },
    'p:A2': {
      drug: { valueId: 'Drug X', seriesId: 's', seriesPoint: 1 },
      cells: { valueId: 'Raji' },
    },
    'p:A3': { drug: { valueId: 'DMSO' }, cells: { valueId: 'Raji' } },
    'p:A4': { drug: { valueId: 'Targets only' }, cells: { valueId: 'Raji' } },
  },
});

const SERIES: Protocol['series'] = {
  s: { top: '10', unit: 'µM', dilutionFactor: '3' },
  s1: { top: '10', unit: 'µM', dilutionFactor: '3' },
  s2: { top: '1', unit: 'µM', dilutionFactor: '2' },
};

const valuesWith = (content: Partial<ProtocolValues>): ProtocolValues => ({
  items: [],
  rows: [],
  ...content,
});

const mainValues = valuesWith({
  rows: [
    { id: 'sec-raji', materialId: 'm-raji' },
    { id: 'sec-tcells', materialId: 'm-tcells' },
    { id: 'sec-drug', materialId: 'm-drug' },
    { id: 'sec-plate', materialId: 'm-plate' },
  ],
  items: [
    { id: 'raji-per', row: 'sec-raji', name: 'Per well', value: '10000', unit: 'cells' },
    { id: 'raji-vol', row: 'sec-raji', name: 'volume per well', value: '50', unit: 'µL' },
    { id: 't-vol', row: 'sec-tcells', name: 'Volume  per well', value: '100', unit: 'µL' },
    { id: 'drug-vol', row: 'sec-drug', name: 'Volume per well', value: '20', unit: 'µL' },
    { id: 'drug-stock', row: 'sec-drug', materialField: 'stock-concentration' },
  ],
});

const protocolOf = (
  plateMaps: PlateMap[],
  values: ProtocolValues,
  materials: MaterialItem[] = MATERIALS
): Protocol =>
  ({
    flowCytometryPanels: [],
    notes: [],
    cards: [],
    plateMaps,
    series: SERIES,
    materials: { items: materials, customGroups: [] },
    values,
    calculations: { items: [], materialSections: [] },
    diluent: '',
  }) as unknown as Protocol;

function tableOf(unlinked: Protocol, unsortedNames: readonly string[] = []): ValueTableGroup[] {
  const protocol = produce(unlinked, draft => {
    linkPlateNames(draft);
    keepRecognizedTerms(draft);
  });
  const board = calculateBoard(collectBoardNames(protocol));
  return buildValueTable(protocol, {
    materials: materialsById(protocol),
    board,
    needs: valueNeeds(protocol, board),
    unsortedNames,
  });
}

const tableFor = (
  plateMaps: PlateMap[],
  values: ProtocolValues,
  materials?: MaterialItem[]
): ValueTableGroup[] => tableOf(protocolOf(plateMaps, values, materials));

const groupNamed = (groups: ValueTableGroup[], label: string) =>
  groups.find(group => group.label === label)!;

const cellsByLabel = (group: ValueTableGroup, rowName: string) =>
  Object.fromEntries(
    group.rows
      .find(row => row.name === rowName)!
      .cells.map(cell => [cell.label, `${cell.value}${cell.unit ? ` ${cell.unit}` : ''}`])
  );

const isCountCell = (cell: ValueCell) => {
  const source = cellSource(cell);
  return source !== undefined && isCellCountSource(source);
};

describe('the values table', () => {
  const groups = tableFor([killingPlate], mainValues);

  it('groups rows like Materials does', () => {
    expect(groups.map(group => group.label)).toEqual([
      'Biological material',
      'Chemicals & proteins',
      'Supplies',
    ]);
  });

  it('puts every number about a material on its one row', () => {
    const chem = groupNamed(groups, 'Chemicals & proteins');
    expect(cellsByLabel(chem, 'Drug X')).toEqual({
      'Volume per well': '20 µL',
      Wells: '2',
      'Top conc.': '10 µM',
      'Dil. factor': `3 ${DILUTION_FACTOR_NOTATION}`,
      Points: '2',
      Replicates: '1',
      'Stock conc.': '10 mM',
    });
    expect(cellsByLabel(chem, 'DMSO')).toEqual({ Wells: '1' });
    expect(cellsByLabel(groupNamed(groups, 'Biological material'), 'Raji')).toMatchObject({
      Wells: '4',
    });
  });

  it('orders columns typed, then plate, then Materials, with Wells leading its per-well numbers', () => {
    expect(groupNamed(groups, 'Chemicals & proteins').columns.map(column => column.label)).toEqual([
      'Wells',
      'Volume per well',
      'Top conc.',
      'Dil. factor',
      'Points',
      'Replicates',
      'Stock conc.',
    ]);
  });

  it('shares a column between labels that differ only in case and spacing', () => {
    const bio = groupNamed(groups, 'Biological material');
    expect(bio.columns.map(column => column.key)).toEqual([
      'total cell conc.',
      'viability',
      'live cell conc.',
      'vol.',
      'live cells',
      'wells',
      'per well',
      'volume per well',
    ]);
  });

  it('lists plate names that are not materials under the plate', () => {
    const supplies = groupNamed(groups, 'Supplies');
    expect(supplies.rows.map(row => [row.name, row.isSubRow])).toEqual([
      ['Assay plate', false],
      ['Targets only', true],
    ]);
    expect(cellsByLabel(supplies, 'Assay plate')).toEqual({ 'Wells used': '4' });
    expect(supplies.rows[1].swatch).toMatchObject({ kind: 'fill' });
  });

  it('puts the plate counts on the Plate material named like the map', () => {
    const plates = [
      material('m-plate', 'Plate', 'supplies', 'Plate'),
      material('m-96', '96-well U-bottom plate', 'supplies', 'Plate'),
      material('m-384', '384-well plate', 'supplies', 'Plate'),
    ];
    const supplies = groupNamed(
      tableFor([{ ...killingPlate, title: '384-well plate' }], valuesWith({}), plates),
      'Supplies'
    );
    const countedOn = supplies.rows
      .filter(row => row.cells.some(cell => cell.label === 'Wells used'))
      .map(row => [row.name, cellsByLabel(supplies, row.name)['Wells used']]);
    expect(countedOn).toEqual([['384-well plate', '4']]);
  });

  it('links plate names to materials named with a note, and to mixes', () => {
    const banded = plateMap('map', 'Assay plate map', {
      lines: [line('drug', ['Drug X', 'DMSO']), line('stim', ['STX', 'Th17 cocktail'])],
      samples: {
        'p:A1': {
          drug: { valueId: 'Drug X' },
          stim: { valueId: 'STX', amount: '10', unit: 'µg/mL' },
        },
        'p:A2': {
          drug: { valueId: 'DMSO' },
          stim: { valueId: 'Th17 cocktail', amount: '5', unit: 'µL' },
        },
      },
    });
    const withNote = [...MATERIALS, material('m-stx', 'STX (stim X description)', 'bio', 'Other')];
    const mix = valuesWith({
      rows: [...mainValues.rows, { id: 'sec-mix', mixName: 'Th17 cocktail' }],
      items: mainValues.items,
    });
    const table = tableOf(protocolOf([banded], mix, withNote));
    const bio = groupNamed(table, 'Biological material');
    const stx = bio.rows.find(row => row.name.startsWith('STX'))!;
    expect(stx.cells.map(cell => cell.label)).toContain('Final conc.');
    expect(stx.swatch).toMatchObject({ kind: 'band' });
    const mixes = groupNamed(table, 'Mixes');
    expect(cellsByLabel(mixes, 'Th17 cocktail')).toMatchObject({ 'Vol./well': '5 µL' });
  });

  it('colors a band row like the legend does, even before a color is picked', () => {
    const plain = (id: string, texts: string[]): PlateLine => ({
      id,
      name: '',
      role: 'auto',
      values: texts.map(text => ({ id: text, text })),
    });
    const banded = plateMap('map', 'Assay plate map', {
      lines: [line('drug', ['Drug X', 'DMSO']), plain('cells', ['Raji'])],
      samples: {
        'p:A1': { drug: { valueId: 'Drug X' }, cells: { valueId: 'Raji' } },
        'p:A2': { drug: { valueId: 'DMSO' } },
      },
    });
    const raji = groupNamed(tableFor([banded], mainValues), 'Biological material').rows.find(
      row => row.name === 'Raji'
    );
    expect(raji?.swatch).toEqual({
      color: indicatorColorOf(banded, banded.lines[1].values[0]),
      kind: 'band',
    });
  });

  it('draws a striped line striped, the way the legend does', () => {
    const striped = plateMap('map', 'Assay plate map', {
      lines: [line('drug', ['Drug X', 'DMSO']), { ...line('cells', ['Raji']), role: 'stripe' }],
      samples: {
        'p:A1': { drug: { valueId: 'Drug X' }, cells: { valueId: 'Raji' } },
        'p:A2': { drug: { valueId: 'DMSO' } },
      },
    });
    const raji = groupNamed(tableFor([striped], mainValues), 'Biological material').rows.find(
      row => row.name === 'Raji'
    );
    expect(raji?.swatch).toMatchObject({ kind: 'stripe' });
  });

  it('shows a recipe under its material with each final in the well, and checks a fold stock', () => {
    const cocktail = {
      ...material(
        'm-th17',
        'Th17 cocktail',
        'chem',
        'Stimulant',
        { 'stock-concentration': '4' },
        {
          'stock-concentration': 'X',
        }
      ),
      recipe: [
        { id: 'r1', materialId: 'm-il6', amount: '20', unit: 'µg/mL' },
        { id: 'r2', materialId: 'm-gone', amount: '2', unit: 'µg/mL' },
      ],
    };
    const withCocktail = [
      ...MATERIALS,
      cocktail,
      material('m-il6', 'IL-6', 'chem', 'Recombinant protein'),
    ];
    const values = valuesWith({
      rows: [{ id: 'sec-th17', materialId: 'm-th17' }],
      items: [
        { id: 'well', name: 'Well volume', value: '80', unit: 'µL' },
        { id: 'th17-vol', row: 'sec-th17', name: 'Volume per well', value: '20', unit: 'µL' },
      ],
    });
    const table = tableOf(protocolOf([], values, withCocktail));
    const chem = groupNamed(table, 'Chemicals & proteins');
    expect(chem.rows.map(row => [row.name, row.isSubRow])).toEqual([
      ['Th17 cocktail', false],
      ['IL-6', true],
      ['Removed from Materials', true],
    ]);
    expect(cellsByLabel(chem, 'Th17 cocktail')).toMatchObject({ 'Final conc.': '1×' });
    expect(cellsByLabel(chem, 'IL-6')).toEqual({
      'Mix conc.': '20 µg/mL',
      'Final conc.': '5 µg/mL',
    });
    expect(chem.columns.map(column => [column.label, column.origin])).toEqual([
      ['Volume per well', 'typed'],
      ['Mix conc.', 'materials'],
      ['Final conc.', 'worked'],
    ]);
  });

  it('gives a column whose numbers come from several places the plain heading', () => {
    const cocktail = {
      ...material('m-th17', 'Th17 cocktail', 'chem', 'Stimulant', { 'stock-concentration': '4' }),
      units: { 'stock-concentration': 'X' },
      recipe: [{ id: 'r1', materialId: 'm-il6', amount: '20', unit: 'µg/mL' }],
    };
    const stimPlate = plateMap('map', 'Assay plate map', {
      lines: [line('stim', ['Drug X'])],
      samples: { 'p:A1': { stim: { valueId: 'Drug X', amount: '1', unit: 'µM' } } },
    });
    const values = valuesWith({
      rows: [{ id: 'sec-th17', materialId: 'm-th17' }],
      items: [
        { id: 'well', name: 'Well volume', value: '80', unit: 'µL' },
        { id: 'th17-vol', row: 'sec-th17', name: 'Volume per well', value: '20', unit: 'µL' },
      ],
    });
    const materials = [...MATERIALS, cocktail, material('m-il6', 'IL-6', 'chem', 'Cytokine')];
    const chem = groupNamed(
      tableOf(protocolOf([stimPlate], values, materials)),
      'Chemicals & proteins'
    );
    const finals = chem.rows.flatMap(row =>
      row.cells.filter(cell => cell.label === 'Final conc.').map(cell => cell.origin)
    );
    expect(new Set(finals)).toEqual(new Set(['plate', 'worked']));
    expect(chem.columns.find(column => column.label === 'Final conc.')?.origin).toBe('worked');
    expect(fillTargets(chem, 'final conc.', 'µM')).toEqual([]);
  });

  it('puts a plate that is not in Materials under Supplies too', () => {
    const killing = { ...killingPlate, title: 'Killing plate' };
    const spare = plateMap('spare', 'Spare plate', {});
    const table = tableFor([killing, spare], mainValues);
    expect(table.map(group => group.label)).not.toContain('Plates');
    expect(groupNamed(table, 'Supplies').rows.map(row => row.name)).toEqual(
      expect.arrayContaining(['Killing plate', 'Spare plate'])
    );
  });

  it('gives each extra series of the same drug its own row under the drug', () => {
    const twins = plateMap('map', 'Assay plate map', {
      lines: [line('cells', ['Raji', 'Jurkat']), line('drug', ['Drug X'])],
      samples: {
        'p:A1': {
          cells: { valueId: 'Raji' },
          drug: { valueId: 'Drug X', seriesId: 's1', seriesPoint: 0 },
        },
        'p:B1': {
          cells: { valueId: 'Jurkat' },
          drug: { valueId: 'Drug X', seriesId: 's2', seriesPoint: 0 },
        },
      },
    });
    const chem = groupNamed(tableFor([twins], mainValues), 'Chemicals & proteins');
    expect(chem.rows.map(row => row.name)).toEqual(['Drug X', 'series 2']);
    expect(cellsByLabel(chem, 'Drug X')).toMatchObject({ 'Top conc.': '10 µM' });
    expect(cellsByLabel(chem, 'series 2')).toMatchObject({ 'Top conc.': '1 µM' });
  });

  it('shows a dilution the Vol./well every dilution shares until it sets its own', () => {
    const shared = valuesWith({
      rows: [{ id: 'sec-drug', materialId: 'm-drug' }],
      items: [{ id: 'every', name: 'Dilution vol./well', value: '20', unit: 'µL' }],
    });
    const chem = groupNamed(tableFor([killingPlate], shared), 'Chemicals & proteins');
    const volume = chem.rows
      .find(row => row.name === 'Drug X')
      ?.cells.find(cell => cell.label === 'Vol./well');
    expect(volume).toMatchObject({
      value: '',
      workedValue: '20',
      unit: 'µL',
      isEditable: false,
      note: "Every dilution's, set as Dilution vol./well in Assay setup",
    });
    const own = groupNamed(tableFor([killingPlate], mainValues), 'Chemicals & proteins');
    const ownCells = own.rows.find(row => row.name === 'Drug X')?.cells ?? [];
    expect(ownCells.some(cell => cell.id.startsWith('dilution-volume:'))).toBe(false);
  });

  it('splits a drug on two plates into a row per plate', () => {
    const plateOne = plateMap('one', 'Plate one', {
      lines: [line('drug', ['Drug X', 'DMSO'])],
      samples: { 'p:A1': { drug: { valueId: 'Drug X' } }, 'p:A2': { drug: { valueId: 'DMSO' } } },
    });
    const plateTwo = plateMap('two', 'Plate two', {
      lines: [line('drug', ['Drug X', 'DMSO'])],
      samples: {
        'p:A1': { drug: { valueId: 'Drug X' } },
        'p:A2': { drug: { valueId: 'Drug X' } },
        'p:A3': { drug: { valueId: 'DMSO' } },
      },
    });
    const chem = groupNamed(tableFor([plateOne, plateTwo], mainValues), 'Chemicals & proteins');
    expect(chem.rows.slice(0, 3).map(row => row.name)).toEqual([
      'Drug X',
      'Plate one',
      'Plate two',
    ]);
    expect(cellsByLabel(chem, 'Plate two')).toEqual({ Wells: '2' });
  });

  it('keeps every row an edit did not touch when the rebuilt table is shared with the last one', () => {
    const edited = valuesWith({
      rows: mainValues.rows,
      items: mainValues.items.map(item =>
        item.id === 'raji-per' ? { ...item, value: '20000' } : item
      ),
    });
    const shared = replaceEqualDeep(groups, tableFor([killingPlate], edited));
    const rowsBefore = new Map(groups.flatMap(group => group.rows).map(row => [row.id, row]));
    const changed = shared
      .flatMap(group => group.rows)
      .filter(row => row !== rowsBefore.get(row.id))
      .map(row => row.name);
    expect(changed).toEqual(['Raji']);
  });
});

describe('short names in the values table', () => {
  it('heads a material row with its short name and keeps the full name in its value names', () => {
    const medium = material('m-med', 'ImmunoCult™-XF T Cell Expansion Medium', 'media', 'Medium', {
      'short-name': 'ImmunoCult XF',
    });
    const values = valuesWith({
      rows: [{ id: 'sec-med', materialId: 'm-med' }],
      items: [{ id: 'med-vol', row: 'sec-med', name: 'Volume per well', value: '100', unit: 'µL' }],
    });
    const groups = tableFor([], values, [...MATERIALS, medium]);
    const [row] = groupNamed(groups, 'Media, buffers & solutions').rows;
    expect(row).toMatchObject({ name: medium.name, shownName: 'ImmunoCult XF' });
    expect(row.cells[0].fullName.startsWith(medium.name)).toBe(true);
  });
});

describe('plate names and needed values in the values table', () => {
  const tCellsWithInstances: MaterialItem = {
    ...material('m-tcells', 'T cells', 'bio', 'Primary cells'),
    instances: {
      label: 'Donors',
      shownFields: [],
      customFields: [],
      rows: [
        { id: 'd1', name: 'D3128', values: {}, units: {} },
        { id: 'd2', name: 'D2044', values: {}, units: {} },
      ],
    },
  };
  const instancePlate = plateMap('map', 'Assay plate map', {
    lines: [line('cells', ['D3128', 'D2044', 'Mystery'])],
    samples: {
      'p:A1': { cells: { valueId: 'D3128', amount: '1e5', unit: 'cells' } },
      'p:A2': { cells: { valueId: 'D2044', amount: '1e5', unit: 'cells' } },
      'p:A3': { cells: { valueId: 'Mystery' } },
    },
  });
  const instanceProtocol = (values: ProtocolValues) =>
    protocolOf([instancePlate], values, [
      ...MATERIALS.filter(item => item.id !== 'm-tcells'),
      tCellsWithInstances,
    ]);
  const noValues = valuesWith({});
  const rowNamed = (groups: ValueTableGroup[], label: string, name: string) =>
    groupNamed(groups, label).rows.find(row => row.name === name)!;

  it("files a donor's wells under its cell material, in the donor's color", () => {
    const table = tableOf(instanceProtocol(noValues));
    const bio = groupNamed(table, 'Biological material');
    expect(bio.rows.map(row => [row.name, row.isSubRow])).toEqual(
      expect.arrayContaining([
        ['T cells', false],
        ['D3128', true],
        ['D2044', true],
      ])
    );
    expect(rowNamed(table, 'Biological material', 'D3128').swatch).toBeDefined();
    const supplyRows = groupNamed(table, 'Supplies').rows.map(row => row.name);
    expect(supplyRows).not.toContain('D3128');
  });

  it('leaves a name still waiting in "From your plate" out of the table', () => {
    const supplyRows = (unsorted: string[]) =>
      groupNamed(tableOf(instanceProtocol(noValues), unsorted), 'Supplies').rows.map(
        row => row.name
      );
    expect(supplyRows([])).toContain('Mystery');
    expect(supplyRows(['Mystery'])).not.toContain('Mystery');
  });

  it('offers the volume the cell math needs on the cell row', () => {
    const table = tableOf(instanceProtocol(noValues));
    const needed = rowNamed(table, 'Biological material', 'T cells').cells.find(
      cell => cell.label === 'Vol./well'
    );
    expect(needed).toMatchObject({ value: '', linkedTo: { kind: 'need' } });
    expect(needed?.neededFor).toEqual(['Cells to prepare for D3128', 'Cells to prepare for D2044']);
  });

  it('marks a blank value that the math is waiting on', () => {
    const values = valuesWith({
      rows: [{ id: 'sec-tcells', materialId: 'm-tcells' }],
      items: [{ id: 't-vol', row: 'sec-tcells', name: 'Volume per well', value: '', unit: 'µL' }],
    });
    const table = tableOf(instanceProtocol(values));
    const cell = rowNamed(table, 'Biological material', 'T cells').cells.find(
      candidate => candidate.label === 'Volume per well'
    );
    expect(cell?.linkedTo).toEqual({ kind: 'saved', source: { kind: 'item', itemId: 't-vol' } });
    expect(cell?.neededFor.length).toBeGreaterThan(0);
  });
});

describe('cells on the values table', () => {
  const tCells = (rows: Array<{ id: string; name: string; values: Record<string, string> }>) => ({
    ...material('m-tcells', 'T cells', 'bio', 'Primary cells'),
    instances: {
      label: 'Donors',
      shownFields: [],
      customFields: [],
      rows: rows.map(row => ({ ...row, units: {} })),
    },
  });
  const cellPlate = plateMap('map', 'Assay plate map', {
    lines: [line('cells', ['Raji', 'D1', 'D2', 'GFP lentivirus'])],
    samples: {
      'p:A1': { cells: { valueId: 'Raji', amount: '1e4', unit: 'cells' } },
      'p:A2': { cells: { valueId: 'D1', amount: '1e5', unit: 'cells' } },
      'p:A3': { cells: { valueId: 'D2', amount: '1e5', unit: 'cells' } },
      'p:A4': { cells: { valueId: 'GFP lentivirus', amount: '5', unit: 'µL' } },
    },
  });
  const plating = valuesWith({
    rows: [{ id: 'sec-tcells', materialId: 'm-tcells' }],
    items: [{ id: 't-vol', row: 'sec-tcells', name: 'Vol./well', value: '100', unit: 'µL' }],
  });
  const cellTable = (items: MaterialItem[], plate = cellPlate) =>
    groupNamed(tableOf(protocolOf([plate], plating, items)), 'Biological material');
  const rowOf = (group: ValueTableGroup, name: string) =>
    group.rows.find(row => row.name === name)!;
  const cellOf = (group: ValueTableGroup, name: string, label: string) =>
    rowOf(group, name).cells.find(cell => cell.label === label);
  const instances = tCells([
    { id: 'd1', name: 'D1', values: { 'live-cells': '9e6' } },
    { id: 'd2', name: 'D2', values: {} },
    { id: 'd3', name: 'D3', values: { viability: '80' } },
  ]);

  it('puts the counts first on a cell row and works out the blanks', () => {
    const bio = cellTable([
      material('m-raji', 'Raji', 'bio', 'Cell line', { 'total-cell-conc': '2e6', viability: '90' }),
    ]);
    expect(bio.columns.slice(0, 5).map(column => column.label)).toEqual([
      'Total cell conc.',
      'Viability',
      'Live cell conc.',
      'Vol.',
      'Live cells',
    ]);
    expect(cellOf(bio, 'Raji', 'Total cell conc.')).toMatchObject({
      value: '2e6',
      unit: 'cells/mL',
    });
    expect(cellOf(bio, 'Raji', 'Live cell conc.')).toMatchObject({
      value: '',
      workedValue: '1.80E+6',
      isEditable: true,
      note: 'Worked out: Total cell conc. × Viability = 2.00E+6 cells/mL × 90%',
      linkedTo: {
        kind: 'saved',
        source: { kind: 'material', materialId: 'm-raji', field: { key: 'live-cell-conc' } },
      },
    });
    expect(cellOf(bio, 'Raji', 'Vol.')?.workedValue).toBeUndefined();
  });

  it('flags typed counts that disagree', () => {
    const bio = cellTable([
      material('m-raji', 'Raji', 'bio', 'Cell line', {
        'total-cell-conc': '2e6',
        viability: '90',
        'live-cell-conc': '5e5',
      }),
    ]);
    expect(cellOf(bio, 'Raji', 'Live cell conc.')).toMatchObject({
      isMismatched: true,
      note: 'Live cell conc. ≠ Total cell conc. × Viability, which gives 1.80E+6 cells/mL',
    });
  });

  it('lists every donor under its material with its own counts, plated or not', () => {
    const bio = cellTable([instances]);
    expect(bio.rows.map(row => [row.name, row.isSubRow])).toEqual([
      ['T cells', false],
      ['D1', true],
      ['D2', true],
      ['D3', true],
    ]);
    expect(rowOf(bio, 'T cells').cells.some(isCountCell)).toBe(false);
    expect(cellOf(bio, 'D1', 'Live cells')?.value).toBe('9e6');
    expect(cellOf(bio, 'D3', 'Viability')?.value).toBe('80');
  });

  it('marks the count a plated subject is missing', () => {
    const bio = cellTable([instances]);
    expect(cellOf(bio, 'D2', 'Live cells')?.neededFor).toEqual(['Cells to prepare for D2']);
    expect(cellOf(bio, 'D1', 'Live cells')?.neededFor).toEqual([]);
  });

  it('shows a plated donor its wells once and the vol./well it shares with its material', () => {
    const bio = cellTable([instances]);
    expect(rowOf(bio, 'D1').cells.filter(cell => cell.label === 'Wells')).toHaveLength(1);
    expect(cellOf(bio, 'D1', 'Wells')?.value).toBe('1');
    expect(cellOf(bio, 'D1', 'Vol./well')).toMatchObject({
      value: '',
      workedValue: '100',
      unit: 'µL',
      isEditable: false,
      note: 'Set on the T cells row',
    });
    expect(cellOf(bio, 'D3', 'Vol./well')).toBeUndefined();
  });

  it('gives a donor in wells and tubes a count per container, each beside its own numbers', () => {
    const mixed = plateMap('map', 'Plates & tubes', {
      otherLabware: [{ id: 't', labware: 'facs', count: 1 }],
      lines: [line('cells', ['D1'])],
      samples: {
        'p:A1': { cells: { valueId: 'D1', amount: '1e5', unit: 'cells' } },
        'p:A2': { cells: { valueId: 'D1', amount: '1e5', unit: 'cells' } },
        't#1:1': { cells: { valueId: 'D1', amount: '5e5', unit: 'cells' } },
      },
    });
    const withTubes = produce(plating, draft => {
      draft.items.push({
        id: 't-tube',
        row: 'sec-tcells',
        name: 'Vol./tube',
        value: '1',
        unit: 'mL',
      });
    });
    const bio = groupNamed(
      tableOf(protocolOf([mixed], withTubes, [instances])),
      'Biological material'
    );
    expect(bio.columns.slice(5).map(column => column.label)).toEqual([
      'Wells',
      'Vol./well',
      'Cells/well',
      'Tubes',
      'Vol./tube',
      'Cells/tube',
    ]);
    expect(cellOf(bio, 'D1', 'Wells')?.value).toBe('2');
    expect(cellOf(bio, 'D1', 'Tubes')?.value).toBe('1');
    expect(cellOf(bio, 'D1', 'Vol./tube')).toMatchObject({ workedValue: '1', unit: 'mL' });
    expect(cellOf(bio, 'D1', 'Samples')).toBeUndefined();
  });

  it('counts the wells of donors on a striped line, which the plate does not count', () => {
    const striped = plateMap('map', 'Assay plate map', {
      lines: [
        { ...line('stim', ['Stim']), role: 'fill' },
        { ...line('donors', ['D1', 'D2']), role: 'stripe' },
      ],
      samples: {
        'p:A1': {
          stim: { valueId: 'Stim' },
          donors: { valueId: 'D1', amount: '1e5', unit: 'cells' },
        },
        'p:A2': {
          stim: { valueId: 'Stim' },
          donors: { valueId: 'D1', amount: '1e5', unit: 'cells' },
        },
        'p:A3': {
          stim: { valueId: 'Stim' },
          donors: { valueId: 'D2', amount: '1e5', unit: 'cells' },
        },
      },
    });
    const bio = cellTable([instances], striped);
    expect(rowOf(bio, 'D1').cells.filter(cell => cell.label === 'Wells')).toHaveLength(1);
    expect(cellOf(bio, 'D1', 'Wells')).toMatchObject({ value: '2', isEditable: false });
    expect(cellOf(bio, 'D2', 'Wells')?.value).toBe('1');
  });

  it('gives a material that is not cells no counts', () => {
    const bio = cellTable([material('m-lenti', 'GFP lentivirus', 'bio', 'Virus or vector')]);
    expect(rowOf(bio, 'GFP lentivirus').cells.some(isCountCell)).toBe(false);
  });

  it('writes a typed count back to the donor in Materials', () => {
    const protocol = protocolOf([cellPlate], plating, [instances]);
    const cell = cellOf(groupNamed(tableOf(protocol), 'Biological material'), 'D2', 'Vol.');
    const written = produce(protocol, draft => {
      const source = cell && cellSource(cell);
      if (source) writeValueSource(draft, source, '2');
    });
    const [item] = written.materials.items;
    expect(item.instances?.rows[1].values['volume']).toBe('2');
    expect(item.instances?.shownFields).toContain('volume');
  });
});

describe('the values table with a drug on two plate maps', () => {
  const groups = tableFor(
    [killingPlate, { ...killingPlate, id: 'second', title: 'Second' }],
    mainValues
  );
  const wellsCells = groupNamed(groups, 'Chemicals & proteins')
    .rows.flatMap(row => row.cells)
    .filter(cell => cell.label === 'Wells')
    .map(cell => [cell.fullName, cell.value]);

  it('shows the total on the drug’s row and each plate’s count under it, named for its plate', () => {
    expect(wellsCells).toEqual([
      ['Drug X wells', '4'],
      ['Drug X wells on Assay plate map', '2'],
      ['Drug X wells on Second', '2'],
      ['DMSO wells', '2'],
      ['DMSO wells on Assay plate map', '1'],
      ['DMSO wells on Second', '1'],
    ]);
  });

  it('shows the plates’ totals on a Plates row and each plate map under it', () => {
    const supplies = groupNamed(groups, 'Supplies').rows.map(row => [
      row.name,
      row.cells.map(cell => `${cell.label} ${cell.value}`).join(', '),
    ]);
    expect(supplies).toEqual([
      ['Assay plate', ''],
      ['Plates', 'Wells used 8, 96-well plates 2'],
      ['Assay plate map', 'Wells used 4'],
      ['Targets only · Assay plate map', 'Wells 1'],
      ['Second', 'Wells used 4'],
      ['Targets only · Second', 'Wells 1'],
    ]);
  });
});

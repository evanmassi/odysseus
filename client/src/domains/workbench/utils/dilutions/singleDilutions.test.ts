import { produce } from 'immer';

import { calculateBoard, nameKey } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { linkPlateNames } from '../materials/renameFollowing';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { singleDilutionPrep } from './dilutionPrep';
import { singleDilutions } from './singleDilutions';

import type { MaterialItem, Protocol, SampleEntry } from '@odysseus/shared-schemas';

const material = (name: string, stock: string, unit: string) =>
  ({
    id: name,
    group: 'chem',
    type: 'Drug or inhibitor',
    name,
    shownFields: ['stock-concentration'],
    values: { 'stock-concentration': stock },
    units: { 'stock-concentration': unit },
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  }) as MaterialItem;

const ROWS = ['A', 'B', 'C', 'D'];

type Fill = (row: string, column: number) => Record<string, SampleEntry>;

const cpiAt = (amount: string, unit = 'µg/mL'): SampleEntry => ({ valueId: 'cpi', amount, unit });

const cpiEverywhere: Fill = (_, column) => ({
  cells: { valueId: 'pbmc', amount: '20000', unit: 'cells' },
  cpi: cpiAt('1'),
  ...(column < 3 && { drug: { valueId: 'a1', seriesId: 'sA1', seriesPoint: column } }),
});

function protocolWith(fill: Fill = cpiEverywhere): Protocol {
  const protocol = {
    pages: [{ id: 'page', name: 'Setup', steps: [] }],
    materials: {
      items: [material('CPI', '1', 'mg/mL'), material('Drug A1', '10', 'mM')],
      customGroups: [],
    },
    values: {
      items: [
        { id: 'total', name: 'Total well vol.', value: '200', unit: 'µL' },
        { id: 'volume', name: 'Dilution vol./well', value: '50', unit: 'µL' },
        { id: 'extra', name: 'Extra (dead vol.)', value: '10', unit: '%' },
      ],
      rows: [],
    },
    calculations: { items: [] },
    series: { sA1: { top: '10', unit: 'µM', dilutionFactor: '3' } },
    plateMaps: [
      plateMapWith({
        title: 'Assay plate',
        plates: [{ id: 'p', labware: '96', name: '' }],
        lines: [
          { id: 'cells', name: '', role: 'stripe', values: [{ id: 'pbmc', text: 'PBMC' }] },
          { id: 'cpi', name: '', role: 'band', values: [{ id: 'cpi', text: 'CPI' }] },
          { id: 'drug', name: '', role: 'auto', values: [{ id: 'a1', text: 'Drug A1' }] },
        ],
        samples: Object.fromEntries(
          ROWS.flatMap(row =>
            Array.from({ length: 6 }, (_, column) => [`p:${row}${column + 1}`, fill(row, column)])
          )
        ),
      }),
    ],
    controls: [],
    flowCytometryPanels: [],
    notes: [],
    cards: [{ id: 'values', type: 'values', page: 'page', x: 0, y: 0, w: 6, h: 6 }],
    diluent: 'RPMI',
  } as unknown as Protocol;
  linkPlateNames(protocol);
  keepRecognizedTerms(protocol);
  return protocol;
}

const boardOf = (protocol: Protocol) => calculateBoard(collectBoardNames(protocol));

const answer = (protocol: Protocol, name: string) => {
  const board = boardOf(protocol);
  const entry = board.names.get(nameKey(name));
  const result = entry && board.results.get(entry.id);
  return result?.status === 'ok' ? result.output.text : `no answer for ${name}`;
};

describe('a drug at one amount', () => {
  it('is one tube for every well that holds it at that amount, with or without other drugs', () => {
    expect(singleDilutions(protocolWith())).toMatchObject([
      { subject: 'CPI', name: 'CPI', value: 1, unit: 'µg/mL', wells: 24 },
    ]);
  });

  it('leaves out cells, amounts with no concentration and dilutions', () => {
    const plain = protocolWith(() => ({
      cells: { valueId: 'pbmc', amount: '20000', unit: 'cells' },
      cpi: cpiAt('5', 'µL'),
      drug: { valueId: 'a1', seriesId: 'sA1', seriesPoint: 0 },
    }));
    expect(singleDilutions(plain)).toEqual([]);
  });

  it('makes a tube for each amount, named by its amount', () => {
    const two = protocolWith(row => ({ cpi: cpiAt(row === 'A' ? '2' : '1') }));
    expect(singleDilutions(two).map(single => [single.name, single.wells])).toEqual([
      ['CPI 2 µg/mL', 6],
      ['CPI 1 µg/mL', 18],
    ]);
    expect(answer(two, 'CPI 2 µg/mL stock to take')).toBe('2.64 µL');
  });

  it('works out the tube from the wells, the vol./well and the stock', () => {
    const protocol = protocolWith();
    expect(answer(protocol, 'CPI working strength')).toBe('4×');
    expect(answer(protocol, 'CPI vol. needed')).toBe('1.32 mL');
    expect(answer(protocol, 'CPI tube vol.')).toBe('1.32 mL');
    expect(answer(protocol, 'CPI working conc.')).toBe('4 µg/mL');
    expect(answer(protocol, 'CPI stock to take')).toBe('5.28 µL');
    expect(answer(protocol, 'CPI diluent in tube')).toBe('1.31 mL');
    const board = boardOf(protocol);
    const total = board.names.get(nameKey('Total RPMI needed'));
    expect(total?.kind === 'calculation' && total.formula).toContain('CPI diluent in tube');
  });

  it('shows the tube to make in Dilutions', () => {
    const protocol = protocolWith();
    const board = boardOf(protocol);
    const prep = singleDilutionPrep(singleDilutions(protocol)[0], protocol, board, 'RPMI');
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.summary).toBe('1 µg/mL · 24 wells');
    expect(prep.points).toMatchObject([
      { volume: '1.32 mL', drugs: [{ final: '1 µg/mL', workingConc: '4 µg/mL' }] },
    ]);
    expect(prep.drugs).toMatchObject([{ stockText: '5.28 µL', stockShown: '1 mg/mL' }]);
    expect(prep.notes).toEqual([['Make', '1.32 mL (5.28 µL stock + 1.31 mL RPMI)']]);
  });

  it('says so when the stock is weaker than the tube needs', () => {
    const weak = produce(protocolWith(), draft => {
      draft.materials.items[0].values['stock-concentration'] = '0.002';
    });
    const board = boardOf(weak);
    const prep = singleDilutionPrep(singleDilutions(weak)[0], weak, board, 'RPMI');
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.warnings.map(warning => warning.text)).toEqual([
      'The stock concentration (2 µg/mL CPI) is lower than the working conc. (4 µg/mL).',
    ]);
  });
});

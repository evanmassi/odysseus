import { produce } from 'immer';

import { calculateBoard, quantityOfName, type SolvedBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { describeName } from '../formulas/nameDisplay';
import { nameUsage } from '../formulas/nameUsage';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { cellWarnings } from './cellCalculations';
import { linkPlateNames } from './renameFollowing';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const pbmc = (live: Record<string, string>): MaterialItem =>
  ({
    id: 'pbmc',
    group: 'bio',
    type: 'Primary cells',
    name: 'PBMC',
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
    instances: {
      label: 'Donors',
      shownFields: [],
      customFields: [],
      rows: [
        { id: 'd1', name: 'Donor 1', values: { 'cells-per-vial': '5e6', ...live }, units: {} },
      ],
    },
  }) as MaterialItem;

function protocolWith(
  live: Record<string, string>,
  values: Array<[name: string, value: string, unit: string]>
): Protocol {
  const cells = Object.fromEntries(
    ['A1', 'A2', 'A3'].map(well => [
      `p:${well}`,
      { d: { valueId: 'v1', amount: '1e5', unit: 'cells' } },
    ])
  );
  return {
    pages: [{ id: 'page', name: 'Setup', steps: [] }],
    materials: { items: [pbmc(live)], customGroups: [] },
    values: {
      rows: [],
      items: values.map(([name, value, unit]) => ({ id: name, name, value, unit })),
    },
    calculations: { items: [] },
    series: {},
    plateMaps: [
      plateMapWith({
        id: 'plate',
        plates: [{ id: 'p', labware: '96', name: '' }],
        lines: [{ id: 'd', name: 'Donors', role: 'auto', values: [{ id: 'v1', text: 'Donor 1' }] }],
        samples: cells,
      }),
    ],
    flowCytometryPanels: [],
    notes: [],
    cards: [
      { id: 'materials', type: 'materials', page: 'page' },
      { id: 'plate-card', type: 'plateMap', page: 'page', shows: 'plate', side: 'assay' },
      { id: 'values', type: 'values', page: 'page' },
    ],
  } as unknown as Protocol;
}

const answer = (board: SolvedBoard, part: string) => {
  const result = board.results.get(`cells:d1:${part}`);
  return result?.status === 'ok' ? result.output.text : result;
};

const calculate = (protocol: Protocol) =>
  calculateBoard(
    collectBoardNames(
      produce(protocol, draft => {
        linkPlateNames(draft);
        keepRecognizedTerms(draft);
      })
    )
  );

const PLATING: Array<[string, string, string]> = [
  ['PBMC volume per well', '100', 'µL'],
  ['PBMC extra', '10', '%'],
];

describe('thawing a specific one from vials', () => {
  const asType = (type: string, perVial: boolean) =>
    produce(protocolWith({ 'live-cells': '1e7' }, PLATING), draft => {
      const [material] = draft.materials.items;
      material.type = type;
      if (!perVial) delete material.instances?.rows[0].values['cells-per-vial'];
    });
  const thaws = (protocol: Protocol) => calculate(protocol).names.has('donor 1 vials to thaw');

  it('thaws a donor from vials and asks for its cells per vial when it has none', () => {
    expect(thaws(asType('Primary cells', false))).toBe(true);
  });

  it('thaws a clone only when it has cells per vial', () => {
    expect([thaws(asType('Cell line', false)), thaws(asType('Cell line', true))]).toEqual([
      false,
      true,
    ]);
  });
});

describe('cell math for a donor on the plate', () => {
  it('works out cells needed, vials, plating concentration, resuspend volume and left over', () => {
    const board = calculate(protocolWith({ 'total-cells': '1e7', viability: '90' }, PLATING));
    expect(answer(board, 'needed')).toBe('3.30E+5 cells');
    expect(answer(board, 'vials')).toBe('1');
    expect(answer(board, 'plating')).toBe('1.00E+6 cells/mL');
    expect(answer(board, 'resuspend')).toBe('9 mL');
    expect(answer(board, 'left-over')).toBe('8.67E+6 cells');
    expect(board.names.get('donor 1 wells')).toMatchObject({ kind: 'count', count: 3 });
    expect(cellWarnings(board).size).toBe(0);
  });

  it('counts every cell of a diluted point, and prepares what its top tube needs', () => {
    const board = calculate(
      produce(protocolWith({ 'live-cells': '1e7' }, PLATING), draft => {
        draft.diluent = '';
        draft.series['s'] = { top: '10,000', unit: 'cells', dilutionFactor: '3' };
        draft.plateMaps[0].samples = Object.fromEntries(
          ['A1', 'A2', 'A3'].map(well => [
            `p:${well}`,
            { d: { valueId: 'v1', seriesId: 's', seriesPoint: 1 } },
          ])
        );
      })
    );
    const read = (name: string) => {
      const entry = board.names.get(name);
      return {
        magnitude: entry && quantityOfName(board, entry)?.magnitude,
        shown: describeName(board, { name }).text,
      };
    };
    expect(read('donor 1 cells on the plate')).toEqual({
      magnitude: expect.closeTo(10000, 6),
      shown: '1.00E+4 cells',
    });
    expect(answer(board, 'needed')).toBe('4.95E+4 cells');
  });

  it('reads the per-well volume and a whole-experiment extra under their other spellings', () => {
    const board = calculate(
      protocolWith({ 'total-cells': '1e7', viability: '90' }, [
        ['PBMC vol./well', '100', 'µL'],
        ['Extra (dead vol.)', '10', '%'],
      ])
    );
    expect(answer(board, 'needed')).toBe('3.30E+5 cells');
    expect(answer(board, 'plating')).toBe('1.00E+6 cells/mL');
  });

  it('counts a value the cell math reads as used', () => {
    const protocol = protocolWith({ 'live-cells': '1e6' }, PLATING);
    const usage = nameUsage(protocol, calculate(protocol), ['PBMC volume per well']);
    expect(usage.get('PBMC volume per well')?.calculationCount).toBe(1);
  });

  it('says what is missing, and warns when the cells fall short', () => {
    const missing = calculate(protocolWith({}, []));
    expect(answer(missing, 'needed')).toBe('3.00E+5 cells');
    expect(answer(missing, 'plating')).toMatchObject({
      status: 'error',
      message: 'Needs "Vol./well" in Values, the volume of cells added to each well',
    });
    expect(answer(missing, 'left-over')).toMatchObject({
      message: 'Needs a live count: Live cells, or Live cell conc. and Vol.',
    });

    const short = calculate(protocolWith({ 'live-cells': '2e5' }, PLATING));
    expect(cellWarnings(short)).toEqual(
      new Map([['cells:d1:left-over', ['Short by 1.30E+5 cells']]])
    );
  });

  it('steps aside for a name the scientist already uses', () => {
    const board = calculate(
      protocolWith({ 'live-cells': '1e6' }, [['Donor 1 total needed', '5', '']])
    );
    expect(answer(board, 'vials')).toMatchObject({
      message: 'Rename "Donor 1 total needed": the cell math for Donor 1 needs that name.',
    });
  });
});

describe('cell math for a donor in tubes', () => {
  const inTubes = (values: Array<[string, string, string]>): Protocol => {
    const protocol = protocolWith({ 'live-cells': '1e7' }, values);
    const [plateMap] = protocol.plateMaps;
    plateMap.plates = [];
    plateMap.otherLabware = [{ id: 't', labware: 'facs', count: 3 }];
    plateMap.samples = Object.fromEntries(
      [1, 2, 3].map(n => [`t#${n}:1`, { d: { valueId: 'v1', amount: '1e5', unit: 'cells' } }])
    );
    return protocol;
  };

  it('reads the volume per tube and names its own lines for tubes', () => {
    const board = calculate(inTubes([['PBMC vol./tube', '1', 'mL']]));
    expect(answer(board, 'needed')).toBe('3.00E+5 cells');
    expect(answer(board, 'plating')).toBe('1.00E+5 cells/mL');
    expect(board.names.get('donor 1 tubes')).toMatchObject({ kind: 'count', count: 3 });
    expect(board.names.has('donor 1 cells in the tubes')).toBe(true);
    expect(board.names.has('donor 1 wells')).toBe(false);
  });

  const inWellsAndTubes = (values: Array<[string, string, string]>): Protocol => {
    const protocol = inTubes([['PBMC volume per well', '100', 'µL'], ...values]);
    const [plateMap] = protocol.plateMaps;
    const cells = (amount: string) => ({ d: { valueId: 'v1', amount, unit: 'cells' } });
    plateMap.plates = [{ id: 'p', labware: '96', name: '' }];
    plateMap.otherLabware = [{ id: 't', labware: 'facs', count: 2 }];
    plateMap.samples = {
      ...Object.fromEntries(['A1', 'A2', 'A3'].map(well => [`p:${well}`, cells('1e5')])),
      ...Object.fromEntries([1, 2].map(n => [`t#${n}:1`, cells('5e5')])),
    };
    const [instance] = protocol.materials.items[0].instances?.rows ?? [];
    instance.values = { 'cells-per-vial': '5e6', 'live-cells': '1e7', 'live-cell-conc': '2e6' };
    return protocol;
  };

  it('thaws once for wells and tubes, then takes and resuspends each container’s cells', () => {
    const board = calculate(
      inWellsAndTubes([
        ['PBMC vol./tube', '1', 'mL'],
        ['PBMC extra', '10', '%'],
      ])
    );
    expect(answer(board, 'needed:well')).toBe('3.30E+5 cells');
    expect(answer(board, 'needed:tube')).toBe('1.10E+6 cells');
    expect(answer(board, 'needed')).toBe('1.43E+6 cells');
    expect(answer(board, 'vials')).toBe('1');
    expect(answer(board, 'plating:well')).toBe('1.00E+6 cells/mL');
    expect(answer(board, 'plating:tube')).toBe('5.00E+5 cells/mL');
    expect(answer(board, 'take:well')).toBe('165 µL');
    expect(answer(board, 'resuspend:well')).toBe('330 µL');
    expect(answer(board, 'take:tube')).toBe('550 µL');
    expect(answer(board, 'resuspend:tube')).toBe('2.2 mL');
    expect(answer(board, 'left-over')).toBe('8.57E+6 cells');
    expect(board.names.get('donor 1 tubes')).toMatchObject({ kind: 'count', count: 2 });
  });

  it('asks for the tubes’ own volume instead of borrowing the wells’', () => {
    expect(answer(calculate(inWellsAndTubes([])), 'plating:tube')).toMatchObject({
      message: 'Needs "Vol./tube" in Values, the volume of cells added to each tube',
    });
  });

  it('asks for the volume per tube in tube words', () => {
    expect(answer(calculate(inTubes([])), 'plating')).toMatchObject({
      message: 'Needs "Vol./tube" in Values, the volume of cells added to each tube',
    });
  });
});

describe('cell math for cells at several cells/well', () => {
  type Wells = Array<[wells: string[], amount: string]>;
  const wellsOf = (row: string, count: number) =>
    Array.from({ length: count }, (_, index) => `${row}${index + 1}`);
  const atDensities = (
    live: Record<string, string>,
    values: Array<[string, string, string]>,
    placed: Wells
  ) =>
    produce(protocolWith(live, values), draft => {
      draft.plateMaps[0].samples = Object.fromEntries(
        placed.flatMap(([wells, amount]) =>
          wells.map(well => [`p:${well}`, { d: { valueId: 'v1', amount, unit: 'cells' } }])
        )
      );
    });
  const asCultured = (protocol: Protocol) =>
    produce(protocol, draft => {
      const [material] = draft.materials.items;
      material.type = 'Cell line';
      delete material.instances?.rows[0].values['cells-per-vial'];
    });
  const THIRDS: Wells = [
    [wellsOf('A', 8), '2e4'],
    [wellsOf('B', 8), '4e4'],
    [wellsOf('C', 8), '8e4'],
  ];
  const tableOf = (board: SolvedBoard) =>
    [...board.names.values()].flatMap(entry =>
      entry.kind === 'calculation' && entry.tableCell
        ? [
            [
              [entry.tableCell.rowLabel, entry.tableCell.rowNote].filter(Boolean).join(' · '),
              entry.tableCell.column,
              answerById(board, entry.id),
            ] as const,
          ]
        : []
    );
  const answerById = (board: SolvedBoard, id: string) => {
    const result = board.results.get(id);
    return result?.status === 'ok' ? result.output.text : result?.message;
  };
  const rowsOf = (board: SolvedBoard) => [...new Set(tableOf(board).map(([label]) => label))];
  const cellAt = (board: SolvedBoard, row: string, column: string) =>
    tableOf(board).find(([label, at]) => label.startsWith(row) && at === column)?.[2];

  it('works out a tube for each, and the total', () => {
    const board = calculate(asCultured(atDensities({ 'live-cell-conc': '1e6' }, PLATING, THIRDS)));
    expect(rowsOf(board)).toEqual([
      '2.00E+4 cells/well · 8 wells',
      '4.00E+4 cells/well · 8 wells',
      '8.00E+4 cells/well · 8 wells',
      'All Donor 1',
    ]);
    const row = (label: string) =>
      [
        'Total needed',
        'Plating conc.',
        'Suspension to make',
        'Stock to take',
        'Diluent to add',
      ].map(column => cellAt(board, label, column));
    expect(row('2.00E+4')).toEqual([
      '1.76E+5 cells',
      '2.00E+5 cells/mL',
      '880 µL',
      '176 µL',
      '704 µL',
    ]);
    expect(row('8.00E+4')).toEqual([
      '7.04E+5 cells',
      '8.00E+5 cells/mL',
      '880 µL',
      '704 µL',
      '176 µL',
    ]);
    expect(cellAt(board, 'All', 'Total needed')).toBe('1.23E+6 cells');
    expect(cellAt(board, 'All', 'Stock to take')).toBe('1.23 mL');
    expect(board.names.get('donor 1 wells at 4.00e+4')).toMatchObject({ kind: 'count', count: 8 });
    expect(board.names.get('donor 1 wells')).toMatchObject({ kind: 'count', count: 24 });
  });

  it('takes and resuspends each from thawed vials, and thaws once', () => {
    const board = calculate(
      atDensities({ 'live-cells': '1e7', 'live-cell-conc': '2e6' }, PLATING, THIRDS)
    );
    expect(cellAt(board, '4.00E+4', 'Vol. to take')).toBe('176 µL');
    expect(cellAt(board, '4.00E+4', 'Resuspend volume')).toBe('880 µL');
    expect(cellAt(board, 'All', 'Vol. to take')).toBe('616 µL');
    expect(answer(board, 'vials')).toBe('1');
    expect(answer(board, 'left-over')).toBe('8.77E+6 cells');
  });

  it('is one tube however the same number is typed', () => {
    const board = calculate(
      asCultured(
        atDensities({ 'live-cell-conc': '1e6' }, PLATING, [
          [['A1'], '2e4'],
          [['A2'], '20,000'],
        ])
      )
    );
    expect(tableOf(board)).toEqual([]);
    expect(answer(board, 'needed')).toBe('4.40E+4 cells');
    expect(answer(board, 'stock')).toBe('44 µL');
  });

  it('says which tube needs a thicker stock, and still works out the others', () => {
    const board = calculate(asCultured(atDensities({ 'live-cell-conc': '5e5' }, PLATING, THIRDS)));
    expect(cellAt(board, '4.00E+4', 'Diluent to add')).toBe('176 µL');
    expect(cellAt(board, '8.00E+4', 'Diluent to add')).toBe(
      'The stock concentration is below the plating concentration for the wells at 8.00E+4'
    );
  });

  it('keeps tubes of their own for wells and flasks with the same cells in them', () => {
    const board = calculate(
      produce(
        asCultured(
          atDensities(
            { 'live-cell-conc': '1e6' },
            [...PLATING, ['PBMC vol./flask', '10', 'mL']],
            THIRDS
          )
        ),
        draft => {
          draft.plateMaps[0].otherLabware = [{ id: 'f', labware: 'T75', count: 1 }];
          draft.plateMaps[0].samples['f#1:1'] = {
            d: { valueId: 'v1', amount: '2e4', unit: 'cells' },
          };
        }
      )
    );
    expect(rowsOf(board)).toEqual([
      '2.00E+4 cells/well · 8 wells',
      '4.00E+4 cells/well · 8 wells',
      '8.00E+4 cells/well · 8 wells',
      '2.00E+4 cells/flask · 1 flask',
      'All Donor 1',
    ]);
    expect(cellAt(board, '2.00E+4 cells/flask', 'Plating conc.')).toBe('2000 cells/mL');
  });

  it('lists wells and tubes as rows too', () => {
    const board = calculate(
      asCultured(
        produce(
          atDensities(
            { 'live-cell-conc': '1e6' },
            [...PLATING, ['PBMC vol./tube', '1', 'mL']],
            [[['A1', 'A2'], '1e5']]
          ),
          draft => {
            draft.plateMaps[0].otherLabware = [{ id: 't', labware: 'facs', count: 1 }];
            draft.plateMaps[0].samples['t#1:1'] = {
              d: { valueId: 'v1', amount: '5e5', unit: 'cells' },
            };
          }
        )
      )
    );
    expect(rowsOf(board)).toEqual([
      '1.00E+5 cells/well · 2 wells',
      '5.00E+5 cells/tube · 1 tube',
      'All Donor 1',
    ]);
    expect(answer(board, 'plating:tube')).toBe('5.00E+5 cells/mL');
  });
});

describe('cell math for cells diluted from a stock', () => {
  const hkca = {
    id: 'hkca',
    group: 'bio',
    type: 'Microbial strain',
    name: 'Heat Killed Candida (Dectin-1 agonist)',
    shownFields: ['stock-concentration', 'short-name'],
    values: { 'stock-concentration': '1e9', 'short-name': 'HKCA' },
    units: { 'stock-concentration': 'cells/mL' },
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  } as unknown as MaterialItem;

  function stockProtocol(): Protocol {
    const base = protocolWith({}, []);
    const cells = Object.fromEntries(
      ['A1', 'A2'].map(well => [
        `p:${well}`,
        { d: { valueId: 'v1', amount: '4e4', unit: 'cells' } },
      ])
    );
    return {
      ...base,
      materials: { items: [hkca], customGroups: [] },
      values: {
        rows: [{ id: 's', materialId: 'hkca' }],
        items: [{ id: 'vol', name: 'Volume per well', value: '20', unit: 'µL', row: 's' }],
      },
      plateMaps: base.plateMaps.map(plateMap => ({
        ...plateMap,
        samples: cells,
        lines: [{ id: 'd', name: '', role: 'band', values: [{ id: 'v1', text: 'HKCA' }] }],
      })),
    } as Protocol;
  }

  const stockAnswer = (board: SolvedBoard, part: string) => {
    const result = board.results.get(`cells:hkca:${part}`);
    return result?.status === 'ok' ? result.output.text : result;
  };

  it('reads the volume per well filed under the full name, and takes stock instead of counting', () => {
    const board = calculate(stockProtocol());
    expect(stockAnswer(board, 'needed')).toBe('8.00E+4 cells');
    expect(stockAnswer(board, 'plating')).toBe('2.00E+6 cells/mL');
    expect(stockAnswer(board, 'suspension')).toBe('40 µL');
    expect(stockAnswer(board, 'stock')).toBe('0.08 µL');
    expect(stockAnswer(board, 'diluent')).toBe('39.9 µL');
    expect(board.results.has('cells:hkca:resuspend')).toBe(false);
    expect(board.results.has('cells:hkca:left-over')).toBe(false);
  });

  it('stops the diluent when the stock is below the plating conc., and adds none when it matches', () => {
    const withStock = (stock: string) =>
      calculate(
        produce(stockProtocol(), draft => {
          draft.materials.items[0].values['stock-concentration'] = stock;
        })
      );
    const weak = withStock('1e6');
    expect(stockAnswer(weak, 'stock')).toBe('80 µL');
    expect(stockAnswer(weak, 'diluent')).toMatchObject({
      status: 'error',
      message: 'The stock concentration is below the plating concentration',
    });
    const matching = withStock('2e6');
    expect(stockAnswer(matching, 'stock')).toBe('40 µL');
    expect(stockAnswer(matching, 'diluent')).toBe('0 µL');
  });
});

describe('cell math from the counts', () => {
  const raji = (values: Record<string, string>) =>
    ({
      id: 'raji',
      group: 'bio',
      type: 'Cell line',
      name: 'Raji',
      shownFields: [],
      values,
      units: {},
      customFields: [],
      fieldLabels: {},
      isSetAside: false,
      recipe: [],
    }) as unknown as MaterialItem;

  function cultureProtocol(values: Record<string, string>): Protocol {
    const base = protocolWith({}, []);
    const wells = ['A', 'B'].flatMap(row =>
      Array.from({ length: 12 }, (_, index) => `p:${row}${index + 1}`)
    );
    const cells = Object.fromEntries(
      wells.map(well => [well, { d: { valueId: 'v1', amount: '1e4', unit: 'cells' } }])
    );
    return {
      ...base,
      materials: { items: [raji(values)], customGroups: [] },
      values: {
        rows: [{ id: 's', materialId: 'raji' }],
        items: [
          { id: 'vol', name: 'Vol./well', value: '100', unit: 'µL', row: 's' },
          { id: 'extra', name: 'Extra (dead vol.)', value: '20', unit: '%' },
        ],
      },
      plateMaps: base.plateMaps.map(plateMap => ({
        ...plateMap,
        samples: cells,
        lines: [{ id: 'd', name: '', role: 'band', values: [{ id: 'v1', text: 'Raji' }] }],
      })),
    } as Protocol;
  }

  const rajiAnswer = (board: SolvedBoard, part: string) => {
    const result = board.results.get(`cells:raji:${part}`);
    return result?.status === 'ok' ? result.output.text : result;
  };

  it('takes from the culture by its live cell conc., worked out from total and viability', () => {
    const board = calculate(
      cultureProtocol({ 'total-cell-conc': '2e6', viability: '90', volume: '5' })
    );
    expect(rajiAnswer(board, 'needed')).toBe('2.88E+5 cells');
    expect(rajiAnswer(board, 'stock')).toBe('160 µL');
    expect(rajiAnswer(board, 'diluent')).toBe('2.72 mL');
    expect(rajiAnswer(board, 'left-over')).toBe('8.71E+6 cells');
    expect(board.names.get('raji live cell conc.')).toMatchObject({
      kind: 'calculation',
      formula: 'Raji total cell conc. × Raji viability',
      isIntermediate: true,
      workedOut: { key: 'cells:raji:group' },
    });
  });

  it('asks for a live count when there is none', () => {
    const board = calculate(cultureProtocol({ 'total-cell-conc': '2e6' }));
    expect(rajiAnswer(board, 'stock')).toMatchObject({
      message: 'Needs a live count: Live cell conc., or Total cell conc. and Viability',
    });
    expect(board.results.has('cells:raji:left-over')).toBe(false);
  });

  it('resuspends a donor from its live cell conc. and vol.', () => {
    const board = calculate(
      protocolWith({ 'live-cell-conc': '8e5', volume: '2', 'cells-per-vial': '' }, PLATING)
    );
    expect(answer(board, 'resuspend')).toBe('1.6 mL');
    expect(answer(board, 'left-over')).toBe('1.27E+6 cells');
  });
});

describe('cells plated through a series', () => {
  it('counts a series whose top is a named value', () => {
    const protocol = produce(
      protocolWith({ 'total-cells': '1e7', viability: '90' }, [
        ...PLATING,
        ['Donor seeding', '2e5', 'cells'],
      ]),
      draft => {
        draft.diluent = '';
        const [plateMap] = draft.plateMaps;
        draft.series = {
          s1: {
            top: '{Donor seeding|Donor seeding}',
            unit: 'cells',
            dilutionFactor: '2',
          },
        };
        ['A1', 'A2', 'A3'].forEach((well, point) => {
          plateMap.samples[`p:${well}`] = {
            d: { valueId: 'v1', seriesId: 's1', seriesPoint: point },
          };
        });
      }
    );
    const board = calculate(protocol);
    expect(answer(board, 'needed')).toBe('4.40E+5 cells');
    expect(board.names.get('donor 1 wells')).toMatchObject({ kind: 'count', count: 3 });
  });
});

describe('cell math from wells and cells/well typed in Values', () => {
  const raji = {
    id: 'raji',
    group: 'bio',
    type: 'Cell line',
    name: 'Raji',
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  } as unknown as MaterialItem;

  type Typed = Array<[name: string, value: string, unit: string]>;

  function rajiProtocol(typed: Typed, isPlated: boolean): Protocol {
    const base = protocolWith({}, []);
    const cells = Object.fromEntries(
      Array.from({ length: 24 }, (_, index) => [
        `p:A${index + 1}`,
        { d: { valueId: 'v1', amount: '1e4', unit: 'cells' } },
      ])
    );
    return {
      ...base,
      materials: { items: [raji], customGroups: [] },
      values: {
        rows: [{ id: 's', materialId: 'raji' }],
        items: [
          { id: 'vol', name: 'Vol./well', value: '100', unit: 'µL', row: 's' },
          { id: 'extra', name: 'Extra (dead vol.)', value: '20', unit: '%' },
          ...typed.map(([name, value, unit]) => ({ id: name, name, value, unit, row: 's' })),
        ],
      },
      plateMaps: isPlated
        ? base.plateMaps.map(plateMap => ({
            ...plateMap,
            samples: cells,
            lines: [{ id: 'd', name: '', role: 'band', values: [{ id: 'v1', text: 'Raji' }] }],
          }))
        : [],
    } as Protocol;
  }

  const rajiAnswer = (board: SolvedBoard, part: string) => {
    const result = board.results.get(`cells:raji:${part}`);
    return result?.status === 'ok' ? result.output.text : result;
  };

  it('prepares cells with no plate from the typed wells and cells/well', () => {
    const board = calculate(
      rajiProtocol(
        [
          ['Wells', '24', ''],
          ['Cells/well', '1e4', 'cells'],
        ],
        false
      )
    );
    expect(rajiAnswer(board, 'plated')).toBe('2.40E+5 cells');
    expect(rajiAnswer(board, 'needed')).toBe('2.88E+5 cells');
    expect(rajiAnswer(board, 'plating')).toBe('1.00E+5 cells/mL');
  });

  it('asks for cells/well when only the wells are typed', () => {
    const board = calculate(rajiProtocol([['Wells', '24', '']], false));
    expect(rajiAnswer(board, 'plated')).toMatchObject({
      status: 'error',
      message: 'Needs "Raji cells/well" in Values',
    });
  });

  it('uses typed wells over the plate’s count, and the plate’s count once cleared', () => {
    const typed = calculate(rajiProtocol([['Wells', '30', '']], true));
    expect(rajiAnswer(typed, 'needed')).toBe('3.60E+5 cells');

    const cleared = calculate(rajiProtocol([['Wells', '', '']], true));
    expect(rajiAnswer(cleared, 'needed')).toBe('2.88E+5 cells');
  });

  it('uses typed cells/well over the plate’s amount', () => {
    const board = calculate(rajiProtocol([['Cells/well', '2e4', 'cells']], true));
    expect(rajiAnswer(board, 'needed')).toBe('5.76E+5 cells');
    expect(rajiAnswer(board, 'plating')).toBe('2.00E+5 cells/mL');
  });

  it('gives a material’s only donor the numbers typed on the material', () => {
    const base = protocolWith({ 'live-cells': '1e7' }, []);
    const board = calculate({
      ...base,
      values: {
        rows: [{ id: 's', materialId: 'pbmc' }],
        items: [
          { id: 'wells', name: 'Wells', value: '3', unit: '', row: 's' },
          { id: 'per-well', name: 'Cells/well', value: '1e5', unit: 'cells', row: 's' },
          { id: 'vol', name: 'Vol./well', value: '100', unit: 'µL', row: 's' },
        ],
      },
      plateMaps: [],
    } as Protocol);
    expect(answer(board, 'needed')).toBe('3.00E+5 cells');
    expect(answer(board, 'plating')).toBe('1.00E+6 cells/mL');
  });
});

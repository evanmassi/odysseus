import { produce } from 'immer';

import { calculateBoard, type SolvedBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { linkPlateNames } from '../materials/renameFollowing';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';
import { keepRecognizedTerms } from '../terms/savedTerms';
import { buildValueTable } from '../values/valueTable';

import { dilutionGroups } from './dilutionGroups';
import { dilutionPrep } from './dilutionPrep';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const ROWS = ['A', 'B', 'C'];
const POINTS = [0, 1, 2, 3];

const cells = (name: string, values: Record<string, string> = {}): MaterialItem => ({
  id: name,
  group: 'bio',
  type: 'Cell line',
  name,
  shownFields: Object.keys(values),
  values,
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

const EFFECTORS = cells('CAR-T', { 'live-cell-conc': '5e6' });
const TARGETS = cells('Raji');

const VOLUMES: Array<[name: string, value: string, unit: string]> = [
  ['CAR-T Vol./well', '50', 'µL'],
  ['Extra (dead vol.)', '10', '%'],
];

function coCulture(materials: MaterialItem[] = [EFFECTORS, TARGETS], values = VOLUMES): Protocol {
  const samples = Object.fromEntries(
    ROWS.flatMap(row =>
      POINTS.map(point => [
        `p:${row}${point + 1}`,
        {
          e: { valueId: 'ev', seriesId: 's', seriesPoint: point },
          t: { valueId: 'tv', amount: '1e4', unit: 'cells' },
        },
      ])
    )
  );
  return {
    pages: [{ id: 'page', name: 'Setup', steps: [] }],
    materials: { items: materials, customGroups: [] },
    values: {
      rows: [],
      items: values.map(([name, value, unit]) => ({ id: name, name, value, unit })),
    },
    calculations: { items: [] },
    series: { s: { top: '8:1', unit: 'N:N', dilutionFactor: '2' } },
    plateMaps: [
      plateMapWith({
        plates: [{ id: 'p', labware: '96', name: '' }],
        lines: [
          { id: 'e', name: '', role: 'auto', values: [{ id: 'ev', text: 'CAR-T' }] },
          { id: 't', name: '', role: 'auto', values: [{ id: 'tv', text: 'Raji' }] },
        ],
        samples,
      }),
    ],
    flowCytometryPanels: [],
    notes: [],
    cards: [
      { id: 'materials', type: 'materials', page: 'page' },
      { id: 'map-card', type: 'plateMap', page: 'page', shows: 'map', side: 'assay' },
      { id: 'values', type: 'values', page: 'page' },
    ],
    diluent: '',
  } as unknown as Protocol;
}

const solve = (protocol: Protocol) => {
  const linked = produce(protocol, draft => {
    linkPlateNames(draft);
    keepRecognizedTerms(draft);
  });
  const board = calculateBoard(collectBoardNames(linked));
  return {
    board,
    prep: dilutionPrep(dilutionGroups(linked, board)[0], linked, board, 'RPMI'),
    linked,
  };
};

const ready = (protocol: Protocol) => {
  const { prep } = solve(protocol);
  if (prep.kind !== 'ready') throw new Error(prep.problem);
  return prep;
};

const problemOf = (protocol: Protocol) => {
  const { prep } = solve(protocol);
  return prep.kind === 'problem' ? prep.problem : undefined;
};

const answer = (board: SolvedBoard, name: string) => {
  const entry = board.names.get(name);
  const result = entry && board.results.get(entry.id);
  return result?.status === 'ok' ? result.output.text : (result?.message ?? 'no such name');
};

const withSeries = (protocol: Protocol, top: string, unit: string) =>
  produce(protocol, draft => {
    draft.series['s'] = { top, unit, dilutionFactor: '2' };
  });

const withoutTargets = (protocol: Protocol) =>
  produce(protocol, draft => {
    for (const lines of Object.values(draft.plateMaps[0].samples)) delete lines['t'];
  });

describe('an E:T dilution', () => {
  it('makes the top tube from the live count and dilutes it down', () => {
    const prep = ready(coCulture());
    expect(prep.summary).toBe('8:1 · 1:2 · 4 points');
    expect(prep.strength).toBeUndefined();
    expect([prep.finalLabel, prep.workingLabel]).toEqual(['Ratio', 'Plating conc. (cells/mL)']);
    expect(
      prep.points.map(({ drugs: [{ final, cellsPerWell, workingConc }] }) => [
        final,
        cellsPerWell,
        workingConc,
      ])
    ).toEqual([
      ['8:1', '8.00E+4', '1.60E+6'],
      ['4:1', '4.00E+4', '8.00E+5'],
      ['2:1', '2.00E+4', '4.00E+5'],
      ['1:1', '1.00E+4', '2.00E+5'],
    ]);
    expect(prep.drugs[0].stockShown).toBe('5.00E+6 cells/mL');
    expect(prep.transferText).toBe('165 µL');
    expect(prep.notes).toEqual([
      ['Top', '330 µL (105.6 µL stock + 224 µL RPMI)'],
      ['Then 2–4', '165 µL RPMI each'],
      ['RPMI total', '719 µL'],
    ]);
    expect(prep.warnings).toEqual([]);
  });

  it('prepares the cells its top tube needs, not only those in the wells', () => {
    const { board } = solve(coCulture());
    expect(board.names.get('car-t cells on the plate')).toMatchObject({ value: '450000' });
    expect(answer(board, 'car-t total needed')).toBe('5.28E+5 cells');
    expect(answer(board, 'raji total needed')).toBe('1.32E+5 cells');
    expect(board.names.has('car-t suspension to make')).toBe(false);
  });

  it('needs the target cells in the same wells, at one number', () => {
    expect(problemOf(withoutTargets(coCulture()))).toContain('Needs the target cells/well');
    const uneven = produce(coCulture(), draft => {
      draft.plateMaps[0].samples['p:A1']['t'].amount = '2e4';
    });
    expect(problemOf(uneven)).toContain('Target cells/well differ');
  });

  it('asks which cells the ratio is for when the wells hold two others', () => {
    const crowded = produce(coCulture(), draft => {
      const [plateMap] = draft.plateMaps;
      plateMap.lines.push({
        id: 'b',
        name: '',
        role: 'auto',
        values: [{ id: 'bv', text: 'Bystanders' }],
      } as (typeof plateMap.lines)[number]);
      for (const lines of Object.values(plateMap.samples)) {
        lines['b'] = { valueId: 'bv', amount: '2e4', unit: 'cells' };
      }
    });
    expect(problemOf(crowded)).toContain('Pick the cells this ratio is for');
    const picked = produce(crowded, draft => {
      draft.plateMaps[0].lines[0].ratioTo = 't';
    });
    expect(ready(picked).points[0].drugs[0].cellsPerWell).toBe('8.00E+4');
  });

  it('still reads the ratio when a few wells hold the effectors alone', () => {
    const control = produce(coCulture(), draft => {
      delete draft.plateMaps[0].samples['p:A1']['t'];
    });
    expect(ready(control).points[0].drugs[0].cellsPerWell).toBe('8.00E+4');
  });
});

describe('a cell number dilution', () => {
  const titration = withSeries(withoutTargets(coCulture()), '1e5', 'cells');

  it('needs no target cells and no total well vol.', () => {
    const prep = ready(titration);
    expect(prep.finalLabel).toBe('Cells/well');
    expect(prep.points.map(({ drugs: [{ final, workingConc }] }) => [final, workingConc])).toEqual([
      ['1.00E+5', '2.00E+6'],
      ['5.00E+4', '1.00E+6'],
      ['2.50E+4', '5.00E+5'],
      ['1.25E+4', '2.50E+5'],
    ]);
    expect(prep.points.every(point => point.drugs[0].cellsPerWell === undefined)).toBe(true);
    expect(prep.drugs[0].stockText).toBe('132 µL');
  });

  it('asks for a live count instead of a stock, in Dilutions and in Values', () => {
    const uncounted = produce(titration, draft => {
      draft.materials.items[0].values = {};
    });
    const { board, prep, linked } = solve(uncounted);
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.drugs[0].stock).toEqual({
      kind: 'problem',
      issue: 'Needs a live count: Live cell conc., or Total cell conc. and Viability',
    });
    const row = buildValueTable(linked, {
      materials: new Map(linked.materials.items.map(item => [item.id, item])),
      board,
      needs: [],
      unsortedNames: [],
    })
      .flatMap(group => group.rows)
      .find(candidate => candidate.name === 'CAR-T');
    expect(row?.cells.map(cell => cell.label)).toContain('Live cell conc.');
  });

  it('says when the count is below the top tube', () => {
    const thin = produce(titration, draft => {
      draft.materials.items[0].values['live-cell-conc'] = '1e6';
    });
    expect(ready(thin).warnings.map(warning => warning.text)).toEqual([
      'The stock concentration (1.00E+6 cells/mL CAR-T) is lower than the top dilution (2.00E+6 cells/mL).',
    ]);
  });

  it('uses the live count for a top in cells/mL too', () => {
    const inWell = withSeries(
      coCulture([EFFECTORS, TARGETS], [...VOLUMES, ['Total well vol.', '200', 'µL']]),
      '5e5',
      'cells/mL'
    );
    const prep = ready(inWell);
    expect(prep.strength).toBe('4×');
    expect(prep.drugs[0].stockShown).toBe('5.00E+6 cells/mL');
    expect(prep.drugs[0].stockText).toBe('132 µL');
  });

  it('keeps wells at one number beside the dilution apart from it', () => {
    const mixed = produce(titration, draft => {
      for (const row of ROWS) {
        draft.plateMaps[0].samples[`p:${row}12`] = {
          e: { valueId: 'ev', amount: '1e5', unit: 'cells' },
        };
      }
    });
    const { board } = solve(mixed);
    expect(board.names.get('car-t wells')).toMatchObject({ count: 15 });
    expect(answer(board, 'car-t total needed for the other wells')).toBe('3.30E+5 cells');
    expect(answer(board, 'car-t plating conc. for the other wells')).toBe('2.00E+6 cells/mL');
    expect(answer(board, 'car-t stock to take for the other wells')).toBe('66 µL');
    expect(answer(board, 'car-t total needed')).toBe('9.90E+5 cells');
  });
});

describe('a dilution of a donor’s cells', () => {
  it('reads the vol./well set on the cells, and counts vials for the top tube', () => {
    const pbmc: MaterialItem = {
      ...cells('PBMC'),
      type: 'Primary cells',
      instances: {
        label: 'Donors',
        shownFields: [],
        customFields: [],
        rows: [
          {
            id: 'd1',
            name: 'CAR-T',
            values: { 'cells-per-vial': '5e5', 'live-cell-conc': '5e6' },
            units: {},
          },
        ],
      },
    };
    const protocol = coCulture(
      [pbmc, TARGETS],
      [
        ['PBMC Vol./well', '50', 'µL'],
        ['Extra (dead vol.)', '10', '%'],
      ]
    );
    const { board, prep } = solve(protocol);
    expect(prep.shared.volumePerWell).toMatchObject({ value: '', inherited: '50' });
    expect(prep.kind === 'ready' && prep.drugs[0].stockText).toBe('105.6 µL');
    expect(answer(board, 'car-t total needed')).toBe('5.28E+5 cells');
    expect(answer(board, 'car-t vials to thaw')).toBe('2');
  });
});

describe('a dilution of beads by ratio to cells', () => {
  const beads: MaterialItem = {
    ...cells('CAR-T', { 'stock-concentration': '4e7' }),
    group: 'chem',
    type: 'Detection reagent',
    units: { 'stock-concentration': 'beads/mL' },
  };

  it('uses the stock on the material, and asks for one when it has none', () => {
    expect(ready(coCulture([beads, TARGETS])).drugs[0].stockText).toBe('13.2 µL');
    const unstocked = { ...beads, values: {}, units: {} };
    expect(ready(coCulture([unstocked, TARGETS])).drugs[0].stock).toMatchObject({
      kind: 'ask',
      need: 'stock',
      unit: 'cells/mL',
    });
  });
});

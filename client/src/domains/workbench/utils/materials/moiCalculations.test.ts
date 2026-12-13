import { produce } from 'immer';

import { dilutionRuns, isDilutionRun } from '../dilutions/dilutionRuns';
import {
  calculateBoard,
  nameKey,
  quantityOfName,
  type SolvedBoard,
} from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { displayValue } from '../formulas/quantities';
import { newPlateMap } from '../plateMap/plateMapEdits';
import { plateAmounts } from '../plateMap/plateMapNames';
import { blankProtocol } from '../protocolFile/blankProtocol';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { addInstance, startInstances, type ListedMaterial } from './materialInstances';
import { materialFromGuess } from './materialItems';
import { EMPTY_LAB_MEMORY } from './materialMemory';
import { linkPlateNames } from './renameFollowing';

import type {
  MaterialItem,
  PlateLine,
  Protocol,
  ProtocolSeries,
  SampleEntry,
} from '@odysseus/shared-schemas';

const TITER = 'titer-per-ml';

const material = (id: string, group: string, type: string, name: string) => {
  const item = materialFromGuess(
    { group, type, name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  item.id = id;
  return item;
};

const lenti = (titer?: string) => {
  const item = material('lenti', 'bio', 'Virus or vector', 'Lenti-GFP');
  if (titer) item.values[TITER] = titer;
  return item;
};

const line = (id: string, text: string, ratioTo?: string): PlateLine => ({
  id,
  name: '',
  role: 'auto',
  values: [{ id: `${id}v`, text }],
  ...(ratioTo && { ratioTo }),
});

const virusIn = (amount: Partial<SampleEntry>): SampleEntry => ({ valueId: 'vv', ...amount });
const cellsIn = (lineId: string, amount: string): Record<string, SampleEntry> => ({
  [lineId]: { valueId: `${lineId}v`, amount, unit: 'cells' },
});

interface Setup {
  materials: MaterialItem[];
  lines: PlateLine[];
  wells: Record<string, Record<string, SampleEntry>>;
  values?: Array<[name: string, value: string, unit: string]>;
  series?: Record<string, ProtocolSeries>;
}

const protocolWith = ({ materials, lines, wells, values = [], series = {} }: Setup): Protocol =>
  produce(blankProtocol(), draft => {
    draft.materials.items = materials;
    draft.values.items = values.map(([name, value, unit]) => ({ id: name, name, value, unit }));
    draft.series = series;
    draft.plateMaps.push({
      ...newPlateMap(),
      id: 'plate',
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines,
      samples: wells,
    });
  });

const solve = (protocol: Protocol) =>
  calculateBoard(
    collectBoardNames(
      produce(protocol, draft => {
        linkPlateNames(draft);
        keepRecognizedTerms(draft);
      })
    )
  );

const answer = (board: SolvedBoard, name: string) => {
  const entry = board.names.get(nameKey(name));
  if (!entry) return 'MISSING';
  if (entry.kind === 'calculation' && entry.problem) return entry.problem;
  const result = board.results.get(entry.id);
  return result?.status === 'ok' ? result.output.text : result;
};

const twoWells = (virus: Partial<SampleEntry>) => ({
  'p:A1': { v: virusIn(virus), ...cellsIn('c', '4e4') },
  'p:A2': { v: virusIn(virus), ...cellsIn('c', '4e4') },
});

const JURKAT = () => material('jurkat', 'bio', 'Cell line', 'Jurkat');

describe('virus dosed by MOI', () => {
  it('works out the virus per well from the MOI, the cells in the well and the titer, then the total', () => {
    const board = solve(
      protocolWith({
        materials: [lenti('2e8'), JURKAT()],
        lines: [line('v', 'Lenti-GFP'), line('c', 'Jurkat')],
        wells: twoWells({ amount: '5', unit: 'MOI' }),
        values: [['Extra (dead vol.)', '10', '%']],
      })
    );
    expect([answer(board, 'Lenti-GFP vol./well'), answer(board, 'Lenti-GFP total needed')]).toEqual(
      ['1 µL', '2.2 µL']
    );
  });

  it('reads the titer of the batch on the wells before the virus’s own', () => {
    const virus = lenti('2e8');
    startInstances(virus, [], []);
    addInstance(virus as ListedMaterial, 'Prep 2', { values: { [TITER]: '1e8' }, units: {} });
    const board = solve(
      protocolWith({
        materials: [virus, JURKAT()],
        lines: [line('v', 'Prep 2'), line('c', 'Jurkat')],
        wells: twoWells({ amount: '5', unit: 'MOI' }),
      })
    );
    expect(board.names.get(nameKey('Prep 2 titer'))).toMatchObject({ value: '1e8', unit: 'TU/mL' });
    expect(answer(board, 'Prep 2 vol./well')).toBe('2 µL');
  });

  it('steps aside for a name the scientist already uses instead of reading it', () => {
    const board = solve(
      protocolWith({
        materials: [lenti('2e8'), JURKAT()],
        lines: [line('v', 'Lenti-GFP'), line('c', 'Jurkat')],
        wells: twoWells({ amount: '5', unit: 'MOI' }),
        values: [['Lenti-GFP vol./well', '999', 'µL']],
      })
    );
    expect(answer(board, 'Lenti-GFP total needed')).toBe(
      'Rename "Lenti-GFP vol./well": the MOI for Lenti-GFP needs that name.'
    );
  });

  it('says what is missing: the titer, cells in the wells, or which cells the MOI is for', () => {
    const noTiter = solve(
      protocolWith({
        materials: [lenti(), JURKAT()],
        lines: [line('v', 'Lenti-GFP'), line('c', 'Jurkat')],
        wells: twoWells({ amount: '5', unit: 'MOI' }),
      })
    );
    const noCells = solve(
      protocolWith({
        materials: [lenti('2e8')],
        lines: [line('v', 'Lenti-GFP')],
        wells: { 'p:A1': { v: virusIn({ amount: '5', unit: 'MOI' }) } },
      })
    );
    const coCulture = (ratioTo?: string) =>
      protocolWith({
        materials: [lenti('2e8'), JURKAT(), material('raji', 'bio', 'Cell line', 'Raji')],
        lines: [line('v', 'Lenti-GFP', ratioTo), line('c', 'Jurkat'), line('r', 'Raji')],
        wells: {
          'p:A1': {
            v: virusIn({ amount: '5', unit: 'MOI' }),
            ...cellsIn('c', '4e4'),
            ...cellsIn('r', '1e4'),
          },
        },
      });
    expect([
      answer(noTiter, 'Lenti-GFP vol./well'),
      answer(noCells, 'Lenti-GFP vol./well'),
      answer(solve(coCulture()), 'Lenti-GFP vol./well'),
      answer(solve(coCulture('c')), 'Lenti-GFP vol./well'),
    ]).toEqual([
      "Needs Lenti-GFP's titer in Materials",
      'Needs cells in these wells',
      'Pick the cells this MOI is for',
      '1 µL',
    ]);
  });

  it('gives each MOI of a series its own volume, and keeps the series out of the Dilutions card', () => {
    const protocol = protocolWith({
      materials: [lenti('2e8'), JURKAT()],
      lines: [line('v', 'Lenti-GFP'), line('c', 'Jurkat')],
      wells: {
        'p:A1': { v: virusIn({ seriesId: 's', seriesPoint: 0 }), ...cellsIn('c', '4e4') },
        'p:A2': { v: virusIn({ seriesId: 's', seriesPoint: 1 }), ...cellsIn('c', '4e4') },
      },
      series: { s: { top: '10', unit: 'MOI', dilutionFactor: '2' } },
    });
    const board = solve(protocol);
    expect([
      answer(board, 'Lenti-GFP vol./well at MOI 10'),
      answer(board, 'Lenti-GFP vol./well at MOI 5'),
      answer(board, 'Lenti-GFP total needed'),
    ]).toEqual(['2 µL', '1 µL', '3 µL']);
    expect(dilutionRuns(protocol).map(run => [run.key, isDilutionRun(run, board)])).toEqual([
      ['s', false],
    ]);
  });

  const seriesWells = {
    'p:A1': { v: virusIn({ seriesId: 's', seriesPoint: 0 }), ...cellsIn('c', '3e5') },
    'p:A2': { v: virusIn({ seriesId: 's', seriesPoint: 1 }), ...cellsIn('c', '3e5') },
  };
  const magnitudeOf = (board: SolvedBoard, name: string) => {
    const entry = board.names.get(nameKey(name));
    return entry && quantityOfName(board, entry)?.magnitude;
  };

  it('doses a diluted MOI by the whole number, not the one it shows', () => {
    const board = solve(
      protocolWith({
        materials: [lenti('1e8'), JURKAT()],
        lines: [line('v', 'Lenti-GFP'), line('c', 'Jurkat')],
        wells: seriesWells,
        series: { s: { top: '10', unit: 'MOI', dilutionFactor: '3' } },
      })
    );
    expect(magnitudeOf(board, 'Lenti-GFP vol./well at MOI 3.33')).toBeCloseTo(1e-5, 9);
    expect(answer(board, 'Lenti-GFP vol./well at MOI 3.33')).toBe('10 µL');
  });

  it('doses a series whose top MOI is named in Values', () => {
    const board = solve(
      protocolWith({
        materials: [lenti('1e8'), JURKAT()],
        lines: [line('v', 'Lenti-GFP'), line('c', 'Jurkat')],
        wells: seriesWells,
        values: [['First MOI', '10', 'MOI']],
        series: { s: { top: 'First MOI', unit: '', dilutionFactor: '2' } },
      })
    );
    expect(answer(board, 'Lenti-GFP vol./well at MOI 10')).toBe('30 µL');
    expect(answer(board, 'Lenti-GFP vol./well at MOI 5')).toBe('15 µL');
  });

  it('shows an MOI before its number and names it on the plate', () => {
    const protocol = protocolWith({
      materials: [lenti('2e8'), JURKAT()],
      lines: [line('v', 'Lenti-GFP'), line('c', 'Jurkat')],
      wells: twoWells({ amount: '5', unit: 'MOI' }),
    });
    expect(displayValue('5', 'MOI')).toBe('MOI 5');
    expect(plateAmounts(protocol.plateMaps[0]).map(amount => amount.name)).toContain(
      'Lenti-GFP MOI'
    );
  });
});

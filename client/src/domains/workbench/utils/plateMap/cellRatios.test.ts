import { normalizePlateMap, type PlateMap } from '@odysseus/shared-schemas';

import { calculateBoard } from '../formulas/boardCalculation';
import { formatRatio } from '../formulas/quantities';

import { cellCount, ratioPartner, ratioRow } from './cellRatios';
import { pointAmount, seriesSummary } from './plateSeries';
import { setRatioPartner } from './wellEdits';

const empty = calculateBoard([]);
const noSeries = {};

const coCulture = (content: Partial<PlateMap> = {}) =>
  ({
    plates: [],
    lines: [
      { id: 't', name: '', role: 'auto', values: [{ id: 'tv', text: 'T cells' }] },
      { id: 'r', name: '', role: 'auto', values: [{ id: 'rv', text: 'Raji' }] },
    ],
    samples: {
      'p:A1': {
        t: { valueId: 'tv', amount: '4:1', unit: 'N:N' },
        r: { valueId: 'rv', amount: '1e4', unit: 'cells' },
      },
      'p:A2': {
        t: { valueId: 'tv', amount: '1:2', unit: 'N:N' },
        r: { valueId: 'rv', amount: '2e4', unit: 'cells' },
      },
    },
    seriesDirections: {},
    counts: {},
    side: 'assay',
    stain: {},
    stainedIn: {},
    ...content,
  }) as PlateMap;

const lineOf = (plateMap: PlateMap, id: string) => {
  const line = plateMap.lines.find(candidate => candidate.id === id);
  if (!line) throw new Error(`no line ${id}`);
  return line;
};

describe('formatRatio', () => {
  it('reads whole numbers on both sides of 1, and 3 significant figures otherwise', () => {
    expect([8, 4, 2, 1, 0.5, 0.25].map(formatRatio)).toEqual([
      '8:1',
      '4:1',
      '2:1',
      '1:1',
      '1:2',
      '1:4',
    ]);
    expect(formatRatio(1.5)).toBe('1.5:1');
    expect(formatRatio(0.75)).toBe('1:1.33');
  });
});

describe('a ratio series', () => {
  it('halves the ratio each point and never reads 0.5:1', () => {
    const series = { top: '8:1', unit: 'N:N', dilutionFactor: '2', direction: 'right' as const };
    expect([0, 1, 2, 3, 4, 5].map(step => pointAmount(series, step, empty).amount)).toEqual([
      '8:1',
      '4:1',
      '2:1',
      '1:1',
      '1:2',
      '1:4',
    ]);
    expect(seriesSummary(series, 'right', empty)).toBe('8:1 ÷2 →');
  });
});

describe('cells worked out from a ratio', () => {
  it('finds the only other counted cells and multiplies per well', () => {
    const plateMap = coCulture();
    const tCells = lineOf(plateMap, 't');
    expect(ratioPartner(plateMap, noSeries, 'p:A1', tCells, empty)?.id).toBe('r');
    expect(cellCount(plateMap, noSeries, 'p:A1', tCells, empty)).toBe(4e4);
    expect(cellCount(plateMap, noSeries, 'p:A2', tCells, empty)).toBe(1e4);
    expect(cellCount(plateMap, noSeries, 'p:A1', lineOf(plateMap, 'r'), empty)).toBe(1e4);
  });

  it('asks for the other cells when more than one could be meant, and uses a picked one', () => {
    const plateMap = coCulture();
    plateMap.lines.push({ id: 'k', name: '', role: 'auto', values: [{ id: 'kv', text: 'K562' }] });
    plateMap.samples['p:A1']['k'] = { valueId: 'kv', amount: '5e3', unit: 'cells' };
    const tCells = lineOf(plateMap, 't');
    expect(ratioPartner(plateMap, noSeries, 'p:A1', tCells, empty)).toBeUndefined();
    setRatioPartner(plateMap, 't', 'k');
    expect(cellCount(plateMap, noSeries, 'p:A1', tCells, empty)).toBe(2e4);
    setRatioPartner(plateMap, 't', '');
    expect(tCells.ratioTo).toBeUndefined();
  });

  it('counts every cell of a diluted point, not the number it shows', () => {
    const series = {
      cells: { top: '1,000,000', unit: 'cells', dilutionFactor: '3' },
      ratio: { top: '10:1', unit: 'N:N', dilutionFactor: '3' },
    };
    const plateMap = coCulture({
      samples: {
        'p:A1': {
          t: { valueId: 'tv', seriesId: 'ratio', seriesPoint: 1 },
          r: { valueId: 'rv', seriesId: 'cells', seriesPoint: 1 },
        },
        'p:A2': {
          t: { valueId: 'tv', seriesId: 'ratio', seriesPoint: 1 },
          r: { valueId: 'rv', amount: '3e4', unit: 'cells' },
        },
      },
    });
    expect(cellCount(plateMap, series, 'p:A1', lineOf(plateMap, 'r'), empty)).toBeCloseTo(
      1e6 / 3,
      4
    );
    expect(cellCount(plateMap, series, 'p:A1', lineOf(plateMap, 't'), empty)).toBeCloseTo(
      1e7 / 9,
      4
    );
    expect(cellCount(plateMap, series, 'p:A2', lineOf(plateMap, 't'), empty)).toBe(1e5);
  });

  it('counts every cell of a top named in Values before it has a dil. factor', () => {
    const board = calculateBoard([
      { kind: 'value', id: 'top', name: 'Top cells', value: '123456', unit: 'cells' },
    ]);
    const series = { cells: { top: 'Top cells', unit: '', dilutionFactor: '' } };
    const plateMap = coCulture({
      samples: { 'p:A1': { r: { valueId: 'rv', seriesId: 'cells', seriesPoint: 0 } } },
    });
    expect(cellCount(plateMap, series, 'p:A1', lineOf(plateMap, 'r'), board)).toBe(123456);
  });

  it('reads a ratio series whose top is a ratio named in Values', () => {
    const board = calculateBoard([
      { kind: 'value', id: 'top', name: 'Top E:T', value: '2:1', unit: 'N:N' },
    ]);
    const series = { ratio: { top: 'Top E:T', unit: '', dilutionFactor: '4' } };
    const plateMap = coCulture({
      samples: {
        'p:A1': {
          t: { valueId: 'tv', seriesId: 'ratio', seriesPoint: 1 },
          r: { valueId: 'rv', amount: '1e4', unit: 'cells' },
        },
      },
    });
    expect(pointAmount(series.ratio, 1, board)).toMatchObject({ amount: '1:2', unit: 'N:N' });
    expect(cellCount(plateMap, series, 'p:A1', lineOf(plateMap, 't'), board)).toBe(5e3);
  });

  it('sums up the editor row: choices, the automatic partner and the worked-out cells', () => {
    const plateMap = coCulture();
    const tCells = lineOf(plateMap, 't');
    expect(ratioRow(plateMap, noSeries, ['p:A1'], tCells, empty)).toEqual({
      isMoi: false,
      choices: [{ lineId: 'r', label: 'Raji' }],
      chosenId: '',
      autoLabel: 'Raji',
      workedOut: '= 4.00E+4 cells',
    });
    expect(ratioRow(plateMap, noSeries, ['p:A1', 'p:A2'], tCells, empty)?.workedOut).toBe(
      'cells differ by well'
    );
    expect(ratioRow(plateMap, noSeries, ['p:A1'], lineOf(plateMap, 'r'), empty)).toBeUndefined();
  });

  it('offers the cells an MOI is for, with their count', () => {
    const plateMap = coCulture();
    plateMap.samples['p:A1']['t'] = { valueId: 'tv', amount: '5', unit: 'MOI' };
    expect(ratioRow(plateMap, noSeries, ['p:A1'], lineOf(plateMap, 't'), empty)).toMatchObject({
      isMoi: true,
      autoLabel: 'Raji',
      workedOut: '= 1.00E+4 cells',
    });
  });

  it('drops a partner that is gone and follows a partner merged into another line', () => {
    const gone = coCulture({
      lines: [
        { id: 't', name: '', role: 'auto', values: [{ id: 'tv', text: 'T cells' }], ratioTo: 'x' },
        { id: 'r', name: '', role: 'auto', values: [{ id: 'rv', text: 'Raji' }] },
      ],
    });
    normalizePlateMap(gone);
    expect(lineOf(gone, 't').ratioTo).toBeUndefined();

    const merged = coCulture();
    merged.lines.push({ id: 'r2', name: '', role: 'auto', values: [{ id: 'rv2', text: 'Raji' }] });
    merged.samples['p:A3'] = { r2: { valueId: 'rv2', amount: '1e4', unit: 'cells' } };
    lineOf(merged, 't').ratioTo = 'r2';
    normalizePlateMap(merged);
    expect(lineOf(merged, 't').ratioTo).toBe('r');
  });
});

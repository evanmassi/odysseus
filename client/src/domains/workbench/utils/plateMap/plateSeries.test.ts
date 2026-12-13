import { calculateBoard, type BoardName } from '../formulas/boardCalculation';
import { displayValue } from '../formulas/quantities';

import {
  readsSeriesAlike,
  pointAmount,
  seriesDilutionFactor,
  seriesSummary,
  seriesTop,
  type PointAmount,
} from './plateSeries';

const empty = calculateBoard([]);
const shown = ({ amount, unit }: PointAmount) => displayValue(amount, unit);
const points = (series: Parameters<typeof pointAmount>[0], board = empty) =>
  [0, 1, 2].map(step => pointAmount(series, step, board));

describe('series points', () => {
  it('divide a dose by the dilution factor at each point', () => {
    expect(points({ top: '300', unit: 'nM', dilutionFactor: '3' })).toEqual([
      { amount: '300', unit: 'nM', unrounded: 300 },
      { amount: '100', unit: 'nM', unrounded: 100 },
      { amount: '33.3', unit: 'nM', unrounded: 300 / 9 },
    ]);
  });

  it('dilute a 1:N top further at each point', () => {
    expect(
      points({ top: '1:10', unit: '1:N', dilutionFactor: '3' }).map(point => point.amount)
    ).toEqual(['10', '30', '90']);
  });

  it('read a start and fold given as board names', () => {
    const board = calculateBoard([
      { kind: 'value', id: 'top', name: 'Top dose', value: '10', unit: 'µM' },
      { kind: 'value', id: 'fold', name: 'Fold', value: '2', unit: 'X' },
    ]);
    expect(points({ top: 'Top dose', unit: 'µM', dilutionFactor: 'fold' }, board)).toEqual([
      { amount: '10', unit: 'µM', unrounded: 10 },
      { amount: '5', unit: 'µM', unrounded: 5 },
      { amount: '2.5', unit: 'µM', unrounded: 2.5 },
    ]);
  });

  it('list typed points as they are', () => {
    expect(points({ typedValues: ['High', 'Low'] })).toEqual([
      { amount: 'High', unit: '' },
      { amount: 'Low', unit: '' },
      { amount: '', unit: '' },
    ]);
  });

  it('keep the start when there is no usable fold', () => {
    expect(pointAmount({ top: '5', unit: 'nM', dilutionFactor: '' }, 2, empty)).toEqual({
      amount: '5',
      unit: 'nM',
      unrounded: 5,
    });
  });
});

describe('reading the top as the board does', () => {
  const amounts = (series: Parameters<typeof pointAmount>[0], board = empty) =>
    points(series, board).map(point => point.amount);

  it('reads thousands commas, k and ×10^ in a typed top', () => {
    expect(amounts({ top: '1,000', unit: 'nM', dilutionFactor: '10' })).toEqual([
      '1000',
      '100',
      '10',
    ]);
    expect(amounts({ top: '10,000', unit: 'cells', dilutionFactor: '2' })[2]).toBe('2500');
    expect(amounts({ top: '1k', unit: 'nM', dilutionFactor: '10' })[1]).toBe('100');
    expect(amounts({ top: '1.5x10^3', unit: 'nM', dilutionFactor: '10' })[1]).toBe('150');
  });

  it('reads a typed top spaced the way the board reads it', () => {
    expect(amounts({ top: '10 000', unit: 'cells', dilutionFactor: '2' })[2]).toBe('2500');
    expect(amounts({ top: '10 k', unit: 'cells', dilutionFactor: '2' })[2]).toBe('2500');
    expect(seriesTop({ top: '5 M', unit: '', dilutionFactor: '2' }, empty)).toEqual({
      value: 5,
      unit: 'M',
    });
  });

  it('reads a top named in Values with thousands commas', () => {
    const board = calculateBoard([
      { kind: 'value', id: 'top', name: 'Top dose', value: '1,000', unit: 'nM' },
    ]);
    const series = { top: 'Top dose', unit: 'nM', dilutionFactor: '10' };
    expect(points(series, board).map(shown)).toEqual(['1000 nM', '100 nM', '10 nM']);
    expect(seriesTop(series, board)).toEqual({ value: 1000, unit: 'nM' });
  });

  it('reads a top naming a per-well calculation as its amount', () => {
    const board = calculateBoard([
      { kind: 'calculation', id: 'top', name: 'Drug mass/well', formula: '50 ng × 2', unit: 'ng' },
    ]);
    const series = { top: 'Drug mass/well', unit: '', dilutionFactor: '10' };
    expect(points(series, board).map(shown)).toEqual(['100 ng', '10 ng', '1 ng']);
    expect(seriesTop(series, board)).toEqual({ value: 100, unit: 'ng' });
  });

  it('gives the prep a top typed with thousands commas', () => {
    expect(seriesTop({ top: '1,000', unit: 'nM', dilutionFactor: '3' }, empty)).toEqual({
      value: 1000,
      unit: 'nM',
    });
  });

  it('gives the prep the whole top, not a rounded one', () => {
    expect(seriesTop({ top: '1234', unit: 'nM', dilutionFactor: '3' }, empty)).toEqual({
      value: 1234,
      unit: 'nM',
    });
  });
});

describe('a series worked out from numbers that show rounded', () => {
  const calculation = (id: string, name: string, formula: string, unit: string): BoardName => ({
    kind: 'calculation',
    id,
    name,
    formula,
    unit,
  });
  const amounts = (series: Parameters<typeof pointAmount>[0], entries: BoardName[]) =>
    points(series, calculateBoard(entries)).map(point => point.amount);
  const sixth = calculation('top', 'Top dose', '1000 µM ÷ 6', 'µM');

  it('divides the whole top, not the one shown', () => {
    const series = { top: 'Top dose', unit: '', dilutionFactor: '3' };
    expect(points(series, calculateBoard([sixth])).map(shown)).toEqual([
      '167 µM',
      '55.6 µM',
      '18.5 µM',
    ]);
    expect(seriesTop(series, calculateBoard([sixth]))?.value).toBeCloseTo(166.6667, 4);
  });

  it('divides by the whole dilution factor, not the one shown', () => {
    const series = { top: '100', unit: 'µM', dilutionFactor: 'Step' };
    const step = calculation('step', 'Step', '10 ÷ 3', '');
    expect(amounts(series, [step])).toEqual(['100', '30', '9']);
    expect(seriesSummary(series, undefined, calculateBoard([step]))).toBe('100 µM, 1:3.33');
    expect(seriesDilutionFactor(series, calculateBoard([step]))).toBeCloseTo(3.3333, 4);
  });

  it('starts from every cell of a count that shows in scientific notation', () => {
    const series = { top: 'Top cells', unit: '', dilutionFactor: '2' };
    const cells: BoardName = {
      kind: 'value',
      id: 'top',
      name: 'Top cells',
      value: '123456',
      unit: 'cells',
    };
    expect(points(series, calculateBoard([cells])).map(shown)).toEqual([
      '1.23E+5 cells',
      '6.17E+4 cells',
      '3.09E+4 cells',
    ]);
  });

  it('shows a count typed with its unit in the top in scientific notation', () => {
    const series = { top: '123456 cells', unit: '', dilutionFactor: '2' };
    expect(points(series).map(shown)).toEqual(['1.23E+5 cells', '6.17E+4 cells', '3.09E+4 cells']);
  });

  it('keeps a named top as it is until the series has a dil. factor', () => {
    const series = { top: 'Top dose', unit: '', dilutionFactor: '' };
    expect(points(series, calculateBoard([sixth])).map(shown)).toEqual([
      '167 µM',
      '167 µM',
      '167 µM',
    ]);
    const about: BoardName = { kind: 'value', id: 't', name: 'Top dose', value: '~10', unit: 'µM' };
    const diluted = { ...series, dilutionFactor: '2' };
    expect(points(diluted, calculateBoard([about])).map(shown)[1]).toBe('~5 µM');
    const words: BoardName = {
      kind: 'value',
      id: 't',
      name: 'Top dose',
      value: 'High',
      unit: 'µM',
    };
    expect(points(series, calculateBoard([words])).map(shown)[0]).toBe('High µM');
  });

  it('keeps ratios whole too', () => {
    const series = (unit: string) => ({ top: 'Start', unit, dilutionFactor: '3' });
    expect(amounts(series('1:N'), [calculation('s', 'Start', '6 ÷ 1000', '1:N')])).toEqual([
      '167',
      '500',
      '1500',
    ]);
    expect(amounts(series('N:N'), [calculation('s', 'Start', '50 ÷ 3', 'N:N')])).toEqual([
      '16.7:1',
      '5.56:1',
      '1.85:1',
    ]);
  });

  it('notices a top that changes by less than it shows', () => {
    const series = [{ top: 'Top dose', unit: '', dilutionFactor: '3' }];
    const nearly = calculation('top', 'Top dose', '1001 µM ÷ 6', 'µM');
    expect(readsSeriesAlike(series, calculateBoard([sixth]), calculateBoard([nearly]))).toBe(false);
  });
});

describe('a plate map reading the board', () => {
  const board = (topDose: string, other: string) =>
    calculateBoard([
      { kind: 'value', id: 'top', name: 'Top dose', value: topDose, unit: 'µM' },
      { kind: 'value', id: 'other', name: 'Other volume', value: other, unit: 'µL' },
    ]);
  const series = [
    { top: 'Top dose', unit: 'µM', dilutionFactor: '3', direction: 'right' as const },
  ];

  it('ignores board changes its series do not read', () => {
    expect(readsSeriesAlike(series, board('10', '50'), board('10', '80'))).toBe(true);
  });

  it('notices when a name its series reads changes', () => {
    expect(readsSeriesAlike(series, board('10', '50'), board('20', '50'))).toBe(false);
  });
});

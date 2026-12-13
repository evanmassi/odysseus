import { calculateBoard } from '../formulas/boardCalculation';

import { readsSeriesAlike, pointAmount, seriesTop } from './plateSeries';

const empty = calculateBoard([]);
const points = (series: Parameters<typeof pointAmount>[0], board = empty) =>
  [0, 1, 2].map(step => pointAmount(series, step, board));

describe('series points', () => {
  it('divide a dose by the dilution factor at each point', () => {
    expect(points({ top: '300', unit: 'nM', dilutionFactor: '3' })).toEqual([
      { amount: '300', unit: 'nM' },
      { amount: '100', unit: 'nM' },
      { amount: '33.3', unit: 'nM' },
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
      { amount: '10 µM', unit: '' },
      { amount: '5 µM', unit: '' },
      { amount: '2.5 µM', unit: '' },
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
    expect(amounts(series, board)).toEqual(['1000 nM', '100 nM', '10 nM']);
    expect(seriesTop(series, board)).toEqual({ value: 1000, unit: 'nM' });
  });

  it('reads a top naming a per-well calculation as its amount', () => {
    const board = calculateBoard([
      { kind: 'calculation', id: 'top', name: 'Drug mass/well', formula: '50 ng × 2', unit: 'ng' },
    ]);
    const series = { top: 'Drug mass/well', unit: '', dilutionFactor: '10' };
    expect(amounts(series, board)).toEqual(['100 ng', '10 ng', '1 ng']);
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

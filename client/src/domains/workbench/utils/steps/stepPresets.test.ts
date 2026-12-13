import { calculateBoard } from '../formulas/boardCalculation';

import { blankOptions, referenceOptions } from './stepPresets';

const board = calculateBoard([
  { kind: 'value', id: 'v1', name: 'Spin time', value: '5', unit: 'min' },
  { kind: 'value', id: 'v2', name: 'Wash volume', value: '300', unit: 'µL' },
  {
    kind: 'item',
    id: 'i1',
    name: 'PBS',
    groupTitle: 'Media, buffers, & solutions',
    hint: '',
    label: 'Buffer',
  },
]);

const perWellBoard = calculateBoard([
  { kind: 'calculation', id: 'c1', name: 'Raji vol./well', formula: '25 µL × 2', unit: 'µL' },
]);

const texts = (label: string, typed: string) =>
  blankOptions(board, label, typed).map(option => option.text);

describe('blankOptions', () => {
  it('offers common choices and board values in the blank’s units when nothing is typed', () => {
    expect(texts('time', 'time')).toEqual([
      '5 min',
      '10 min',
      '30 min',
      '1 h',
      'overnight',
      'Spin time',
    ]);
  });

  it('offers a per-well calculation for a volume', () => {
    expect(blankOptions(perWellBoard, 'volume', 'raji')).toEqual([
      { text: 'Raji vol./well', name: 'Raji vol./well' },
    ]);
  });

  it('turns a typed number into one option per unit', () => {
    expect(texts('volume', '250')).toEqual(['250 µL', '250 mL']);
  });

  it('filters by what was typed', () => {
    expect(texts('temperature', 'ice')).toEqual(['on ice']);
  });

  it('finds a choice written in capitals however it was typed', () => {
    expect(texts('temperature', 'rt')).toEqual(['RT']);
    expect(texts('temperature', 'RT')).toEqual(['RT']);
    expect(texts('readout', 'Lumin')).toEqual(['luminescence']);
  });

  it('offers board materials for blanks it has no choices for', () => {
    expect(blankOptions(board, 'buffer', 'buffer')).toEqual([{ text: 'PBS', name: 'PBS' }]);
  });
});

describe('referenceOptions', () => {
  const names = (typed: string) => referenceOptions(board, typed).map(option => option.name);

  it('offers every board name whose words start with what was typed, best starts first', () => {
    expect(names('vol')).toEqual(['Wash volume']);
    expect(names('p')).toEqual(['PBS']);
    expect(names('')).toEqual(['Spin time', 'Wash volume', 'PBS']);
    expect(names('x')).toEqual([]);
  });
});

import { colorLinesOf, normalizePlateMap, type PlateMap } from '@odysseus/shared-schemas';

import { calculateBoard } from '../formulas/boardCalculation';

import { plateMapWith } from './fixtures/plateMaps';
import { printedLineAt } from './wellContents';

const board = calculateBoard([]);
const series = { s: { top: '10', unit: 'nM', dilutionFactor: '3' } };

function twoDrugs(samples: PlateMap['samples']): PlateMap {
  const card = plateMapWith({
    plates: [{ id: 'p', labware: '384', name: '' }],
    lines: [
      { id: 'a', name: '', role: 'fill', values: [{ id: 'x', text: 'Drug A' }] },
      { id: 'b', name: '', role: 'fill', values: [{ id: 'y', text: 'Drug B' }] },
    ],
    samples,
  });
  normalizePlateMap(card);
  return card;
}

const printedAt = (card: PlateMap, key: string) => {
  const printed = printedLineAt(card, series, key, colorLinesOf(card), board);
  return printed && [printed.label, printed.readable];
};

describe('what a well prints', () => {
  it('is the dose alone, the color saying which drug, or the name when there is no dose', () => {
    const card = twoDrugs({
      'p:A1': { a: { valueId: 'x', seriesId: 's', seriesPoint: 1 } },
      'p:A2': { a: { valueId: 'x' } },
    });
    expect(printedAt(card, 'p:A1')).toEqual(['', '3.33 nM']);
    expect(printedAt(card, 'p:A2')).toEqual(['Drug A', '']);
  });

  it('is the dose two drugs share in one well, and nothing when their doses differ', () => {
    const card = twoDrugs({
      'p:A1': {
        a: { valueId: 'x', seriesId: 's', seriesPoint: 0 },
        b: { valueId: 'y', seriesId: 's', seriesPoint: 0 },
      },
      'p:A2': {
        a: { valueId: 'x', seriesId: 's', seriesPoint: 0 },
        b: { valueId: 'y', seriesId: 's', seriesPoint: 1 },
      },
    });
    expect(printedAt(card, 'p:A1')).toEqual(['', '10 nM']);
    expect(printedAt(card, 'p:A2')).toBeUndefined();
  });
});

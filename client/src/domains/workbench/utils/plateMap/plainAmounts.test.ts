import { plateMapWith } from './fixtures/plateMaps';
import { plainAmountProgress, plainAmountsOf } from './plainAmounts';

import type { PlateMap, SampleEntry } from '@odysseus/shared-schemas';

const LINE = { id: 'l', name: '', role: 'auto' as const, values: [{ id: 'raji', text: 'Raji' }] };

const plateAt = (wells: Record<string, Omit<SampleEntry, 'valueId'>>): PlateMap =>
  plateMapWith({
    plates: [{ id: 'p', labware: '96', name: '' }],
    lines: [LINE],
    samples: Object.fromEntries(
      Object.entries(wells).map(([well, entry]) => [
        `p:${well}`,
        { l: { valueId: 'raji', ...entry } },
      ])
    ),
  });

const cells = (amount: string) => ({ amount, unit: 'cells' });
const progressOf = (plate: PlateMap, ...wells: string[]) =>
  wells.map(well => plainAmountProgress(plate, `p:${well}`, LINE));

describe('the amounts one name is at', () => {
  it('are listed smallest first with their wells, the same number once', () => {
    const plate = plateAt({ A1: cells('8e4'), A2: cells('2e4'), A3: cells('20,000') });
    expect(plainAmountsOf(plate, 'l', 'raji').map(({ text, keys }) => [text, keys])).toEqual([
      ['2.00E+4 cells', ['p:A2', 'p:A3']],
      ['8.00E+4 cells', ['p:A1']],
    ]);
  });

  it('shade from the strongest down, whatever they are measured in', () => {
    expect(
      progressOf(
        plateAt({ A1: cells('2e4'), A2: cells('4e4'), A3: cells('8e4') }),
        'A1',
        'A2',
        'A3'
      )
    ).toEqual([1, 0.5, 0]);
    expect(
      progressOf(
        plateAt({ A1: { amount: '1', unit: 'µM' }, A2: { amount: '500', unit: 'nM' } }),
        'A1',
        'A2'
      )
    ).toEqual([0, 1]);
    expect(
      progressOf(
        plateAt({ A1: { amount: '100', unit: '1:N' }, A2: { amount: '10', unit: '1:N' } }),
        'A1',
        'A2'
      )
    ).toEqual([1, 0]);
  });

  it('do not shade when there is one, or when they cannot be compared', () => {
    expect(progressOf(plateAt({ A1: cells('2e4'), A2: cells('2e4') }), 'A1', 'A2')).toEqual([
      undefined,
      undefined,
    ]);
    expect(
      progressOf(plateAt({ A1: cells('2e4'), A2: { amount: '5', unit: 'µM' } }), 'A1', 'A2')
    ).toEqual([undefined, undefined]);
    expect(
      progressOf(plateAt({ A1: cells('2e4'), A2: { amount: 'some', unit: '' } }), 'A1', 'A2')
    ).toEqual([undefined, undefined]);
  });
});

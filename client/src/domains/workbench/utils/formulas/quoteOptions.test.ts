import { calculateBoard } from './boardCalculation';
import { quoteOptions } from './quoteOptions';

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

describe('quoteOptions', () => {
  const names = (typed: string) => quoteOptions(board, typed).map(option => option.name);

  it('offers every board name whose words start with what was typed, best starts first', () => {
    expect(names('vol')).toEqual(['Wash volume']);
    expect(names('p')).toEqual(['PBS']);
    expect(names('')).toEqual(['Spin time', 'Wash volume', 'PBS']);
    expect(names('x')).toEqual([]);
  });
});

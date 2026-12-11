import { kindOptions, parseKindValue } from './materialSelectOptions';

describe('kindOptions', () => {
  it('reads back a custom group whose name holds a bar', () => {
    const [option] = kindOptions(['Cells | lines']).filter(
      candidate => candidate.group === 'Cells | lines'
    );
    expect(parseKindValue(String(option.value))).toEqual({
      group: 'custom:Cells | lines',
      type: 'Other',
    });
  });
});

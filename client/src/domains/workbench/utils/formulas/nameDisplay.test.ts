import { calculateBoard } from './boardCalculation';
import { describeName, readsNamesAlike } from './nameDisplay';

const board = (topDose: string, other: string) =>
  calculateBoard([
    { kind: 'value', id: 'top', name: 'Top dose', value: topDose, unit: 'µM' },
    { kind: 'value', id: 'other', name: 'Other volume', value: other, unit: 'µL' },
  ]);

describe("a name's text", () => {
  const textOf = (name: string, formula: string, unit: string) =>
    describeName(calculateBoard([{ kind: 'calculation', id: 'c', name, formula, unit }]), { name })
      .text;

  it('says a per-well or per-tube answer is per well or per tube', () => {
    expect(textOf('Raji vol./well', '25 µL × 2', 'µL')).toBe('50 µL/well');
    expect(textOf('Raji cells/well', '2 × 5000 cells', 'cells')).toBe('1.00E+4 cells/well');
    expect(textOf('Medium vol./tube', '1 mL × 2', 'mL')).toBe('2 mL/tube');
    expect(textOf('Raji total needed', '25 µL × 2', 'mL')).toBe('0.05 mL');
  });

  it('says a typed per-well amount is per well too', () => {
    const typed = (name: string, value: string, unit: string) =>
      describeName(calculateBoard([{ kind: 'value', id: 'v', name, value, unit }]), { name }).text;
    expect(typed('Drug X vol./well', '50', 'µL')).toBe('50 µL/well');
    expect(typed('Stock vol.', '50', 'µL')).toBe('50 µL');
  });

  it("is ? when the answer can't be put in its chosen unit, or isn't worked out", () => {
    expect(textOf('Raji vol./well', '2 × 5000 cells', 'µL')).toBe('?');
    expect(textOf('Raji vol./well', '1 ÷ 0', 'µL')).toBe('?');
  });
});

describe('names read alike', () => {
  it('ignores board changes to names that were not asked about', () => {
    expect(readsNamesAlike([{ name: 'Top dose' }], board('10', '50'), board('10', '80'))).toBe(
      true
    );
  });

  it('notices when a name asked about shows differently', () => {
    expect(readsNamesAlike([{ name: 'Top dose' }], board('10', '50'), board('20', '50'))).toBe(
      false
    );
  });
});

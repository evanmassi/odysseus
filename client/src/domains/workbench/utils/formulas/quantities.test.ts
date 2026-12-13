import {
  DILUTION_FACTOR_NOTATION,
  displayValue,
  formatCount,
  formatNumberIn,
  formatQuantityIn,
  formatNumber,
  quantityOf,
  shortNumber,
  workingValue,
} from './quantities';

describe('number display', () => {
  it('writes counts of cells and particles in scientific notation when large or tiny', () => {
    expect(formatCount(40000)).toBe('4.00E+4');
    expect(formatCount(1490000)).toBe('1.49E+6');
    expect(formatCount(0.0000565)).toBe('5.65E-5');
    expect(formatCount(9999)).toBe('9999');
    expect(formatCount(99999)).toBe('1.00E+5');
  });

  it('writes every other number plainly', () => {
    expect(formatNumber(40000)).toBe('40000');
    expect(formatNumber(1490000)).toBe('1490000');
    expect(formatNumber(12345.6)).toBe('12300');
    expect(formatNumber(0.0000565)).toBe('0.0000565');
    expect(formatNumber(0.000000697)).toBe('0.000000697');
  });

  it('keeps three figures and never falls into e-notation', () => {
    expect(shortNumber(1234)).toBe('1230');
    expect(shortNumber(10 / 3 ** 15)).toBe('0.000000697');
    expect(shortNumber(1e-7)).toBe('0.0000001');
    expect(shortNumber(-0.00000025)).toBe('-0.00000025');
  });

  it('picks scientific notation by unit: counts yes, volumes, speeds and dilutions no', () => {
    expect(formatNumberIn(2000000, 'cells/mL')).toBe('2.00E+6');
    expect(formatNumberIn(100000000, 'TU/mL')).toBe('1.00E+8');
    expect(formatNumberIn(12000, 'µL')).toBe('12000');
    expect(formatQuantityIn({ magnitude: 0.012, dimension: { volume: 1 } }, 'µL')).toEqual({
      text: '12000 µL',
      unrounded: '12000 µL',
    });
    expect(displayValue('12000', '× g')).toBe('12000×g');
    expect(workingValue('10000', DILUTION_FACTOR_NOTATION)).toBe('10000');
  });

  it('shows typed plain numbers the same way, and leaves anything else as typed', () => {
    expect(displayValue('40000', 'cells')).toBe('4.00E+4 cells');
    expect(displayValue('3333.3333333333335', 'cells')).toBe('3330 cells');
    expect(displayValue('1.2M', 'cells/mL')).toBe('1.2M cells/mL');
    expect(displayValue('10000', '1:N')).toBe('1:10000');
  });

  it('shows a series dilution as 1:N but works with N in formulas', () => {
    expect(displayValue('3', DILUTION_FACTOR_NOTATION)).toBe('1:3');
    expect(workingValue('3', DILUTION_FACTOR_NOTATION)).toBe('3');
    expect(quantityOf('3', DILUTION_FACTOR_NOTATION)?.magnitude).toBe(3);
  });

  it('keeps ratios as plain numbers', () => {
    const quantity = quantityOf('10000', '1:N');
    expect(quantity && formatQuantityIn(quantity, '1:N')).toEqual({
      text: '1:10000',
      unrounded: '1:10000',
    });
  });

  it('keeps the whole number beside the rounded one, without float noise', () => {
    const volume = { volume: 1 };
    expect(formatQuantityIn({ magnitude: 0.1 / 3, dimension: volume }, 'auto')).toEqual({
      text: '33.3 mL',
      unrounded: '33.3333333333 mL',
    });
    expect(formatQuantityIn({ magnitude: 0.1 + 0.2, dimension: volume }, 'auto').unrounded).toBe(
      '300 mL'
    );
    expect(formatQuantityIn({ magnitude: 0.3, dimension: {} }, 'N:N')).toEqual({
      text: '1:3.33',
      unrounded: '1:3.33333333333',
    });
  });

  it('will not write zero or less as a ratio', () => {
    expect(formatQuantityIn({ magnitude: 0, dimension: {} }, '1:N')).toMatchObject({
      text: '?',
      error: 'The ratio needs to be greater than 0',
    });
    expect(formatQuantityIn({ magnitude: -2, dimension: {} }, 'N:N')).toMatchObject({
      text: '?',
      error: 'The ratio needs to be greater than 0',
    });
  });
});

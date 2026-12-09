import { fireEvent, render, screen } from '@testing-library/react';

import { PAIR_NOTATION } from '../../../../utils/formulas/quantities';

import { WorkbenchValueAmountField } from './WorkbenchValueAmountField';

const UNITS = [
  { value: '', label: 'none' },
  { value: 'µL', label: 'µL' },
];

describe('the amount and unit field', () => {
  it('reads "unit" in an empty unit box and hands back the unit picked', () => {
    const picked: string[] = [];
    render(
      <WorkbenchValueAmountField
        size="sm"
        value=""
        unit=""
        unitOptions={UNITS}
        onValueChange={() => undefined}
        onUnitChange={unit => picked.push(unit)}
      />
    );
    const unitBox = screen.getByRole('combobox', { name: 'Amount, unit' });
    expect(unitBox).toHaveTextContent('unit');
    fireEvent.click(unitBox);
    fireEvent.click(screen.getByRole('option', { name: 'µL' }));
    expect(picked).toEqual(['µL']);
  });

  it('splits a ratio into two number boxes', () => {
    const typed: string[] = [];
    render(
      <WorkbenchValueAmountField
        size="inline"
        value="10:1"
        unit={PAIR_NOTATION}
        onValueChange={value => typed.push(value)}
        onUnitChange={() => undefined}
      />
    );
    expect(screen.getByRole('textbox', { name: 'Amount, first part' })).toHaveValue('10');
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount, second part' }), {
      target: { value: '5' },
    });
    expect(typed).toEqual(['10:5']);
  });

  it('shows a unit with no choices as text and hands back the number on leaving', () => {
    const left: string[] = [];
    render(
      <WorkbenchValueAmountField
        size="xs"
        value="2e6"
        unit="cells"
        unitOptions={[]}
        label="Cells per vial"
        onValueChange={() => undefined}
        onValueBlur={value => left.push(value)}
        onUnitChange={() => undefined}
      />
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('cells')).toBeInTheDocument();
    fireEvent.blur(screen.getByRole('textbox', { name: 'Cells per vial' }));
    expect(left).toEqual(['2e6']);
  });
});

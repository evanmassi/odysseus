import { useState } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { DatePicker } from './DatePicker';

function Expiry() {
  const [date, setDate] = useState('2026-12-13');
  return <DatePicker value={date} clearable aria-label="Expires" onChange={setDate} />;
}

const picker = () => screen.getByRole('combobox', { name: 'Expires' });
const clearButton = () => screen.getByRole('button', { name: 'Clear date' });

describe('clearing a date from the keyboard', () => {
  it.each(['Enter', ' '])('lets "%s" press Clear date', key => {
    render(<Expiry />);
    act(() => clearButton().focus());
    expect(fireEvent.keyDown(clearButton(), { key })).toBe(true);
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });

  it('goes back to the empty date', () => {
    render(<Expiry />);
    act(() => clearButton().focus());
    fireEvent.click(clearButton());
    expect(screen.queryByRole('button', { name: 'Clear date' })).not.toBeInTheDocument();
    expect(picker()).toHaveFocus();
  });

  it('still opens the date on Enter', () => {
    render(<Expiry />);
    act(() => picker().focus());
    fireEvent.keyDown(picker(), { key: 'Enter' });
    expect(screen.getByRole('spinbutton', { name: 'month' })).toHaveFocus();
  });
});

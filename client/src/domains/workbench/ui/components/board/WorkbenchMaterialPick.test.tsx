import { useState } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { WorkbenchMaterialPick } from './WorkbenchMaterialPick';

function DonorPick() {
  const [donors, setDonors] = useState([{ value: 'd1', label: 'D2044' }]);
  const [chosen, setChosen] = useState<string>();
  return (
    <WorkbenchMaterialPick
      label="Which donor"
      newLabel="New donor…"
      example="Donor 2"
      options={donors}
      value={chosen}
      shouldTypeWhenEmpty={false}
      onPick={setChosen}
      onCreate={name => {
        setDonors(current => [...current, { value: 'd2', label: name }]);
        setChosen('d2');
      }}
    />
  );
}

describe('a New … box', () => {
  afterEach(() => vi.useRealTimers());

  it('shows a check beside what it saved, then lets it go', () => {
    vi.useFakeTimers();
    render(<DonorPick />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Which donor' }));
    fireEvent.click(screen.getByRole('option', { name: 'New donor…' }));
    const typing = screen.getByRole('textbox', { name: 'Which donor, new to Materials' });
    fireEvent.change(typing, { target: { value: 'D9999' } });
    fireEvent.blur(typing);

    const box = screen.getByRole('combobox', { name: 'Which donor' });
    expect(box).toHaveTextContent('D9999');
    expect(screen.getByRole('img', { name: 'Saved' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole('img', { name: 'Saved' })).toHaveClass('opacity-0');
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByRole('img', { name: 'Saved' })).not.toBeInTheDocument();
    expect(box).toHaveTextContent('D9999');
  });
});

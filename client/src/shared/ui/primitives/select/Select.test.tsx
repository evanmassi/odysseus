import { fireEvent, render, screen } from '@testing-library/react';

import { Select } from './Select';

const OPTIONS = [
  { value: 'pbs', label: 'PBS' },
  { value: 'stain', label: 'Stain buffer' },
  { value: 'brilliant', label: 'Brilliant stain buffer' },
  { value: 'new', label: 'New material…', isAlwaysShown: true },
];

describe('a searchable Select', () => {
  it('narrows its list to what is typed, keeping the always-shown choices', () => {
    render(<Select isSearchable options={OPTIONS} aria-label="Buffer" />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Buffer' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search Buffer' }), {
      target: { value: 'stain' },
    });
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual([
      'Stain buffer',
      'Brilliant stain buffer',
      'New material…',
    ]);
  });

  it('picks the first match with Enter', () => {
    const picked: Array<string | number | null> = [];
    render(
      <Select
        isSearchable
        options={OPTIONS}
        aria-label="Buffer"
        onChange={value => picked.push(value)}
      />
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Buffer' }));
    const search = screen.getByRole('textbox', { name: 'Search Buffer' });
    fireEvent.change(search, { target: { value: 'brill' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(picked).toEqual(['brilliant']);
  });
});

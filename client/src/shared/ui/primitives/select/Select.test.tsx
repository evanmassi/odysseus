import { useState } from 'react';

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

  it('keeps the focus where it is when its list is pressed, as on the scrollbar', () => {
    const onBlur = vi.fn();
    render(
      <div onBlur={onBlur}>
        <Select isSearchable options={OPTIONS} aria-label="Buffer" />
      </div>
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Buffer' }));
    const search = screen.getByRole('textbox', { name: 'Search Buffer' });
    onBlur.mockClear();
    const isFocusMoved = fireEvent.mouseDown(screen.getByRole('listbox'));
    expect(isFocusMoved).toBe(false);
    expect(search).toHaveFocus();
    expect(onBlur).not.toHaveBeenCalled();
    expect(fireEvent.mouseDown(search)).toBe(true);
  });

  it('finds a choice by the line beneath its name', () => {
    const described = [
      { value: 'xf', label: 'Immunocult XF', description: 'ImmunoCult-XF T Cell Expansion Medium' },
      { value: 'pbs', label: 'PBS' },
    ];
    render(<Select isSearchable options={described} aria-label="Diluent" />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Diluent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search Diluent' }), {
      target: { value: 'expansion' },
    });
    expect(screen.getAllByRole('option')).toHaveLength(1);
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

  it('does nothing on Enter when nothing matches', () => {
    const picked: Array<string | number | null> = [];
    render(
      <Select
        isSearchable
        options={OPTIONS.filter(option => !option.isAlwaysShown)}
        aria-label="Buffer"
        onChange={value => picked.push(value)}
      />
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Buffer' }));
    const search = screen.getByRole('textbox', { name: 'Search Buffer' });
    fireEvent.change(search, { target: { value: 'zzzz' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(picked).toEqual([]);
    expect(screen.getByText('No options found')).toBeInTheDocument();
  });

  it('hands the typed search to the choice it picks', () => {
    const picked: Array<[string | number | null, string]> = [];
    render(
      <Select
        isSearchable
        options={OPTIONS}
        aria-label="Buffer"
        onChange={(value, searchText) => picked.push([value, searchText])}
      />
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Buffer' }));
    const search = screen.getByRole('textbox', { name: 'Search Buffer' });
    fireEvent.change(search, { target: { value: 'HBSS' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(picked).toEqual([['new', 'HBSS']]);
  });
});

describe('typing on a closed Select', () => {
  const UNITS = [
    { value: 'mL', label: 'mL' },
    { value: 'µL', label: 'µL' },
    { value: 'µg/mL', label: 'µg/mL' },
  ];

  it('reads µ as the u a person types', () => {
    const picked: unknown[] = [];
    render(
      <Select options={UNITS} value="mL" aria-label="Unit" onChange={value => picked.push(value)} />
    );
    const unit = screen.getByRole('combobox', { name: 'Unit' });
    fireEvent.keyDown(unit, { key: 'u' });
    fireEvent.keyDown(unit, { key: 'g' });
    expect(picked).toEqual(['µL', 'µg/mL']);
  });

  it('steps to the next choice with the same letter each time it is pressed, then wraps', () => {
    const picked: unknown[] = [];
    function UnitPicker() {
      const [unit, setUnit] = useState<string | number | null>('mL');
      return (
        <Select
          options={UNITS}
          value={unit}
          aria-label="Unit"
          onChange={value => {
            picked.push(value);
            setUnit(value);
          }}
        />
      );
    }
    render(<UnitPicker />);
    const unit = screen.getByRole('combobox', { name: 'Unit' });
    fireEvent.keyDown(unit, { key: 'u' });
    fireEvent.keyDown(unit, { key: 'u' });
    fireEvent.keyDown(unit, { key: 'u' });
    expect(picked).toEqual(['µL', 'µg/mL', 'µL']);
  });

  it('moves the highlight of an open list the same way', () => {
    const picked: unknown[] = [];
    render(<Select options={UNITS} aria-label="Unit" onChange={value => picked.push(value)} />);
    const unit = screen.getByRole('combobox', { name: 'Unit' });
    fireEvent.click(unit);
    fireEvent.keyDown(unit, { key: 'u' });
    fireEvent.keyDown(unit, { key: 'u' });
    fireEvent.keyDown(unit, { key: 'Enter' });
    expect(picked).toEqual(['µg/mL']);
  });

  it('picks the choice typed to in an open list when Tab leaves it, and nothing when none was', () => {
    const picked: unknown[] = [];
    render(<Select options={UNITS} aria-label="Unit" onChange={value => picked.push(value)} />);
    const unit = screen.getByRole('combobox', { name: 'Unit' });
    fireEvent.click(unit);
    fireEvent.keyDown(unit, { key: 'Tab' });
    expect(picked).toEqual([]);
    expect(unit).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(unit);
    fireEvent.keyDown(unit, { key: 'u' });
    fireEvent.keyDown(unit, { key: 'Tab' });
    expect(picked).toEqual(['µL']);
  });
});

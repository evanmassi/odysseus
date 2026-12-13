import { useRef } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';

import { WorkbenchLabwarePickerPanel } from './WorkbenchLabwarePickerPanel';

import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';

const card: ShownPlateMap = {
  ...newPlateMap(),
  id: 'map',
  plates: [
    { id: 'p1', labware: '96', name: '' },
    { id: 'p2', labware: '96', name: '' },
  ],
  side: 'assay',
  activeTabId: 'p1',
  showsReplicatesAsOne: false,
};

const onCountChange = vi.fn();
const onClose = vi.fn();

function OpenSelector() {
  const anchorRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={anchorRef} type="button">
        Add labware
      </button>
      <p>Elsewhere</p>
      <WorkbenchLabwarePickerPanel
        card={card}
        anchorRef={anchorRef}
        onCountChange={onCountChange}
        onClose={onClose}
      />
    </>
  );
}

function typeCount(typed: string) {
  render(<OpenSelector />);
  const box = screen.getByRole('textbox', { name: 'Count of 96-well plate' });
  act(() => box.focus());
  fireEvent.change(box, { target: { value: typed } });
  return box;
}

const leave = (box: HTMLElement) => act(() => box.blur());

describe('leaving a labware count box', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['', '  ', '2', 'two', '-1'])(
    'changes nothing and shows the count again on "%s"',
    typed => {
      const box = typeCount(typed);
      leave(box);
      expect(onCountChange).not.toHaveBeenCalled();
      expect(box).toHaveValue('2');
    }
  );

  it('changes the count to a number typed over it', () => {
    const box = typeCount('5');
    leave(box);
    expect(onCountChange.mock.calls).toEqual([['96', 5]]);
  });

  it('shows the count still on the map while taking filled labware away is being confirmed', () => {
    const box = typeCount('1');
    leave(box);
    expect(onCountChange.mock.calls).toEqual([['96', 1]]);
    expect(box).toHaveValue('2');
  });

  it('keeps a typed count when a click elsewhere closes the list', () => {
    typeCount('3');
    fireEvent.pointerDown(screen.getByText('Elsewhere'));
    expect(onCountChange.mock.calls).toEqual([['96', 3]]);
    expect(onClose).toHaveBeenCalled();
  });
});

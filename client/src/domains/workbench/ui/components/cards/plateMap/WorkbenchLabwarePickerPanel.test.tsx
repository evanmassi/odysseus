import { useRef, useState } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';

import { WorkbenchLabwarePickerPanel } from './WorkbenchLabwarePickerPanel';

import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';

const withPlates = (count: number): ShownPlateMap => ({
  ...newPlateMap(),
  id: 'map',
  plates: Array.from({ length: count }, (_, at) => ({
    id: `p${at + 1}`,
    labware: '96' as const,
    name: '',
  })),
  side: 'assay',
  activeTabId: 'p1',
  showsReplicatesAsOne: false,
});

const card = withPlates(2);

const onCountChange = vi.fn();
const onClose = vi.fn();

function OpenSelector() {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(true);
  const [shown, setShown] = useState(card);
  return (
    <>
      <button ref={anchorRef} type="button">
        Add labware
      </button>
      <p>Elsewhere</p>
      {isOpen && (
        <WorkbenchLabwarePickerPanel
          card={shown}
          anchorRef={anchorRef}
          onCountChange={(type, count) => {
            onCountChange(type, count);
            if (count > shown.plates.length) setShown(withPlates(count));
          }}
          onClose={() => {
            onClose();
            setIsOpen(false);
          }}
        />
      )}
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

  it('stays in the box on Enter, with the new count', () => {
    fireEvent.keyDown(typeCount('5'), { key: 'Enter' });
    expect(onCountChange.mock.calls).toEqual([['96', 5]]);
    const box = screen.getByRole('textbox', { name: 'Count of 96-well plate' });
    expect(box).toHaveFocus();
    expect(box).toHaveValue('5');
  });

  it('keeps a typed count when a click elsewhere closes the list', () => {
    typeCount('3');
    fireEvent.pointerDown(screen.getByText('Elsewhere'));
    expect(onCountChange.mock.calls).toEqual([['96', 3]]);
    expect(onClose).toHaveBeenCalled();
  });
});

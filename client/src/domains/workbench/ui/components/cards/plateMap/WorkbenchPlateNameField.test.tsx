import { useState } from 'react';

import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';

import { WorkbenchPlateNameField } from './WorkbenchPlateNameField';

function LineName({ offers }: { offers?: string[] }) {
  const [name, setName] = useState('Drug');
  return (
    <>
      <WorkbenchPlateNameField
        name={name}
        shown={name}
        label="Line name"
        className=""
        offers={offers}
        onRename={setName}
      />
      <button type="button">Next control</button>
    </>
  );
}

const shownName = (name: string) => screen.getByRole('button', { name });
const nameBox = () => screen.getByRole('textbox', { name: 'Line name' });

function startTyping(typed: string, offers?: string[]) {
  render(<LineName offers={offers} />);
  fireEvent.click(shownName('Drug'));
  fireEvent.change(nameBox(), { target: { value: typed } });
}

function pressReportingDefault(element: HTMLElement, key: string) {
  const event = createEvent.keyDown(element, { key });
  fireEvent(element, event);
  return event.defaultPrevented;
}

const moveFocusTo = (element: HTMLElement) => act(() => element.focus());

describe('leaving an inline name box', () => {
  it('goes back to the name on Enter, without passing that Enter on to it', () => {
    startTyping('Treatment');
    expect(pressReportingDefault(nameBox(), 'Enter')).toBe(true);
    expect(shownName('Treatment')).toHaveFocus();
  });

  it('goes back to the old name on Escape', () => {
    startTyping('Treatment');
    expect(pressReportingDefault(nameBox(), 'Escape')).toBe(true);
    expect(shownName('Drug')).toHaveFocus();
  });

  it('stays on whatever was pressed or tabbed to', () => {
    startTyping('Treatment');
    moveFocusTo(shownName('Next control'));
    expect(shownName('Treatment')).toBeInTheDocument();
    expect(shownName('Next control')).toHaveFocus();
  });
});

describe('the names offered under an inline name box', () => {
  it('can be tabbed to, and go back to the name once one is chosen', () => {
    startTyping('C', ['Cells']);
    moveFocusTo(shownName('Cells'));
    expect(shownName('Cells')).toHaveFocus();
    fireEvent.click(shownName('Cells'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(shownName('Cells')).toHaveFocus();
  });

  it('keep what was typed when they are tabbed past', () => {
    startTyping('C', ['Cells']);
    moveFocusTo(shownName('Cells'));
    moveFocusTo(shownName('Next control'));
    expect(shownName('C')).toBeInTheDocument();
  });

  it('close on Escape, back to the old name', () => {
    startTyping('C', ['Cells']);
    moveFocusTo(shownName('Cells'));
    fireEvent.keyDown(shownName('Cells'), { key: 'Escape' });
    expect(shownName('Drug')).toHaveFocus();
  });
});

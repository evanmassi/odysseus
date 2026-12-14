import { act, fireEvent, render, screen } from '@testing-library/react';

import { useWorkbenchStore } from '../stores/workbenchStore';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';

import { useUndoStepEnds } from './useUndoStepEnds';

const { getState } = useWorkbenchStore;
const titleNow = () => getState().protocol.title;
const retitle = (title: string) =>
  getState().updateProtocol(draft => {
    draft.title = title;
  });

function Boxes() {
  useUndoStepEnds();
  return (
    <>
      <input aria-label="Title" onChange={event => retitle(event.target.value)} />
      <div
        role="grid"
        tabIndex={0}
        onKeyDown={event => {
          retitle(`${titleNow()}${event.key}`);
          if (event.key.length === 1) screen.getByRole('textbox').focus();
        }}
      />
    </>
  );
}

const box = () => screen.getByRole('textbox');
const grid = () => screen.getByRole('grid');
const handled = () =>
  act(() => {
    vi.advanceTimersByTime(1);
  });
const type = (text: string) => {
  fireEvent.keyDown(box(), { key: text.at(-1) });
  fireEvent.change(box(), { target: { value: text } });
  handled();
};

describe('one undo step', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getState().openProtocol(blankProtocol(), 'plate.json');
    render(<Boxes />);
  });
  afterEach(() => vi.useRealTimers());

  it('is a run of typing, capitals and corrections included', () => {
    type('A');
    fireEvent.keyDown(box(), { key: 'Shift' });
    type('AB');
    fireEvent.keyDown(box(), { key: 'Backspace' });
    type('A');
    getState().undo();
    expect(titleNow()).toBe(blankProtocol().title);
  });

  it.each(['Escape', 'Enter', 'Tab'])('ends at %s, however soon the next edit comes', key => {
    type('A');
    fireEvent.keyDown(box(), { key });
    handled();
    type('AB');
    getState().undo();
    expect(titleNow()).toBe('A');
  });

  it('ends at a press of the mouse', () => {
    type('A');
    fireEvent.pointerDown(document.body);
    handled();
    type('AB');
    getState().undo();
    expect(titleNow()).toBe('A');
  });

  it('keeps what leaving a box changes with what was typed in it', () => {
    type('A');
    fireEvent.keyDown(box(), { key: 'Escape' });
    retitle('Α');
    handled();
    getState().undo();
    expect(titleNow()).toBe(blankProtocol().title);
  });

  it('is each key on its own outside a box', () => {
    act(() => grid().focus());
    const before = titleNow();
    fireEvent.keyDown(grid(), { key: 'Delete' });
    handled();
    fireEvent.keyDown(grid(), { key: 'Delete' });
    handled();
    getState().undo();
    expect(titleNow()).toBe(`${before}Delete`);
  });

  it('ends at a press even when the next key comes before the page caught up', () => {
    type('A');
    fireEvent.pointerDown(document.body);
    act(() => grid().focus());
    fireEvent.keyDown(grid(), { key: 'D' });
    handled();
    getState().undo();
    expect(titleNow()).toBe('A');
  });

  it('starts with the letter that opened the box', () => {
    const before = titleNow();
    act(() => grid().focus());
    fireEvent.keyDown(grid(), { key: 'D' });
    handled();
    type('DM');
    getState().undo();
    expect(titleNow()).toBe(before);
  });
});

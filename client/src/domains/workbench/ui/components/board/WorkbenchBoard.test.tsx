import { act, fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { openCard } from '../../../utils/cards/createCard';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { CARD_PANELS } from './cardPanels';
import { WorkbenchBoard } from './WorkbenchBoard';

import type { MockInstance } from 'vitest';

const noteCard = () => useWorkbenchStore.getState().protocol.cards[0];
const noteTitle = () => useWorkbenchStore.getState().protocol.notes[0].title;
const titleButton = () => screen.getByRole('button', { name: /^staining/i });
const titleField = () => screen.queryByRole('textbox', { name: 'Card title' });

function openBoard() {
  const protocol = blankProtocol();
  protocol.notes = [{ id: 'n1', title: 'Staining', body: [] }];
  protocol.cards = [];
  openCard(protocol, { type: 'note', shows: 'n1' }, protocol.pages[0].id).w = 4;
  useWorkbenchStore.getState().openProtocol(protocol, 'board.json');
  render(
    <RestingTooltipProvider>
      <WorkbenchBoard />
    </RestingTooltipProvider>
  );
}

function rename(text: string, key: 'Enter' | 'Escape') {
  fireEvent.click(titleButton());
  const field = screen.getByRole('textbox', { name: 'Card title' });
  field.focus();
  fireEvent.change(field, { target: { value: text } });
  fireEvent.keyDown(field, { key });
}

describe('renaming a card from its title', () => {
  it('opens on one click and saves on Enter', () => {
    openBoard();
    rename('Stain day', 'Enter');
    expect(noteTitle()).toBe('Stain day');
    expect(titleField()).toBeNull();
  });

  it('keeps the old title on Escape', () => {
    openBoard();
    rename('Stain day', 'Escape');
    expect(noteTitle()).toBe('Staining');
  });

  it('goes back to the card type name when the title is cleared', () => {
    openBoard();
    rename('  ', 'Enter');
    expect(noteTitle()).toBe('Notes');
  });

  it('moves the card, without opening the rename, when the title is dragged', () => {
    const layout = [
      vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body),
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1200),
    ];
    openBoard();
    const title = titleButton();
    fireEvent.mouseDown(title, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(document, { clientX: 60, clientY: 10 });
    fireEvent.mouseMove(document, { clientX: 400, clientY: 10 });
    fireEvent.mouseUp(document, { clientX: 400, clientY: 10 });
    fireEvent.click(title);
    layout.forEach(measure => measure.mockRestore());
    expect(noteCard().x).toBeGreaterThan(0);
    expect(titleField()).toBeNull();
  });
});

describe('a card that breaks', () => {
  const originalPanel = CARD_PANELS.values;
  let isBroken: boolean;
  let quiet: MockInstance[];

  beforeEach(() => {
    isBroken = true;
    quiet = (['error', 'group'] as const).map(method =>
      vi.spyOn(console, method).mockImplementation(() => undefined)
    );
    CARD_PANELS.values = () => {
      if (isBroken) throw new Error('broken');
      return <p>Values are back</p>;
    };
    const protocol = blankProtocol();
    const [page] = protocol.pages;
    protocol.cards = [];
    openCard(protocol, { type: 'values' }, page.id);
    openCard(protocol, { type: 'calculations' }, page.id);
    useWorkbenchStore.getState().openProtocol(protocol, 'board.json');
    render(
      <RestingTooltipProvider>
        <WorkbenchBoard />
      </RestingTooltipProvider>
    );
  });

  afterEach(() => {
    CARD_PANELS.values = originalPanel;
    quiet.forEach(spy => spy.mockRestore());
  });

  it('says so in its own place and leaves the other cards alone', () => {
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByText("This card couldn't load")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^calculations/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Close card' })).toHaveLength(2);
  });

  it('comes back by itself once an edit or undo fixes it', () => {
    isBroken = false;
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.title = 'Fixed';
      })
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Values are back')).toBeInTheDocument();
  });
});

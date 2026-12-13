import { fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { openCard } from '../../../utils/cards/createCard';
import { newFlowCytometryPanel } from '../../../utils/flowCytometry/flowCytometryPanel';
import { newNote } from '../../../utils/notes/noteEdits';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { CARD_HEADER_CONTROLS } from './cardPanels';

import type { FlowCytometryPanelCard, NoteCard } from '@odysseus/shared-schemas';

function openBoth() {
  const note = { ...newNote(), title: 'Thaw notes' };
  const panel = { ...newFlowCytometryPanel(), title: 'T cell panel' };
  const protocol = produce(blankProtocol(), draft => {
    draft.cards = [];
    draft.notes.push(note);
    draft.flowCytometryPanels.push(panel);
    openCard(draft, { type: 'note', shows: note.id }, draft.pages[0].id);
    openCard(draft, { type: 'flowCytometryPanel', shows: panel.id }, draft.pages[0].id);
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'remove.json');
}

const shownOnBoard = () => {
  const { cards, notes, flowCytometryPanels } = useWorkbenchStore.getState().protocol;
  return {
    cards: cards.map(card => card.type),
    notes: notes.map(note => note.title),
    panels: flowCytometryPanels.map(panel => panel.title),
  };
};

const cardOf = (type: 'note' | 'flowCytometryPanel') =>
  useWorkbenchStore.getState().protocol.cards.find(card => card.type === type);

describe('the remove button in a card header', () => {
  beforeEach(openBoth);

  it('removes the note it names after asking, and leaves the panel', () => {
    const Controls = CARD_HEADER_CONTROLS.note!;
    render(<Controls card={cardOf('note') as NoteCard} />, { wrapper: RestingTooltipProvider });
    fireEvent.click(screen.getByRole('button', { name: 'Remove this note' }));
    expect(screen.getByText(/"Thaw notes" will be permanently removed/)).toBeInTheDocument();
    expect(shownOnBoard().notes).toEqual(['Thaw notes']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(shownOnBoard()).toEqual({
      cards: ['flowCytometryPanel'],
      notes: [],
      panels: ['T cell panel'],
    });
  });

  it('removes the panel it names after asking, and leaves the note', () => {
    const Controls = CARD_HEADER_CONTROLS.flowCytometryPanel!;
    render(<Controls card={cardOf('flowCytometryPanel') as FlowCytometryPanelCard} />, {
      wrapper: RestingTooltipProvider,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Remove this panel' }));
    expect(screen.getByText(/"T cell panel" will be permanently removed/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(shownOnBoard()).toEqual({ cards: ['note'], notes: ['Thaw notes'], panels: [] });
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { WorkbenchCardRail } from './WorkbenchCardRail';

import type { NotePart } from '@odysseus/shared-schemas';

const DECAY: NotePart[] = [
  {
    kind: 'paragraph',
    runs: [
      { kind: 'text', text: 'The half' },
      { kind: 'text', text: 'life', isBold: true },
      { kind: 'text', text: ' is ' },
      { kind: 'reference', name: 'Decay time' },
      { kind: 'text', text: '.' },
    ],
  },
  { kind: 'paragraph', runs: [{ kind: 'text', text: 'Wash' }] },
];

const noteTitles = () => useWorkbenchStore.getState().protocol.notes.map(note => note.title);

async function openNoteMenu() {
  const protocol = blankProtocol();
  protocol.notes = [{ id: 'n1', title: 'Decay', body: DECAY }];
  useWorkbenchStore.getState().openProtocol(protocol, 'rail.json');
  render(<WorkbenchCardRail />);
  const railItem = screen.getByRole('button', { name: /^Note/ });
  fireEvent.click(railItem);
  await waitFor(() => expect(screen.getByRole('menuitem', { name: /^New note/ })).toHaveFocus());
  return railItem;
}

const pressOnFocused = (key: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key });

describe('the Show menu on the rail', () => {
  it('previews a note as it reads, with no space inside a partly bold word', async () => {
    await openNoteMenu();
    expect(screen.getByRole('menuitem', { name: /^Decay/ })).toHaveTextContent(
      'DecayThe halflife is Decay time. Wash'
    );
  });

  it('reaches Remove with the arrow keys and removes from there', async () => {
    const railItem = await openNoteMenu();
    pressOnFocused('ArrowDown');
    pressOnFocused('ArrowDown');
    const remove = screen.getByRole('menuitem', { name: 'Remove Decay' });
    expect(remove).toHaveFocus();
    expect(remove).not.toHaveClass('hidden');
    fireEvent.click(remove);
    expect(railItem).toHaveFocus();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(noteTitles()).toEqual([]);
  });

  it('leaves focus on the rail item when the last thing in it is removed', async () => {
    await openNoteMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove Decay' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull());
    const railItem = screen.getByRole('button', { name: /^Note/ });
    expect(railItem).toHaveFocus();
    fireEvent.click(railItem);
    expect(noteTitles()).toHaveLength(1);
  });

  it('gives focus back to the rail when Escape closes it', async () => {
    const railItem = await openNoteMenu();
    pressOnFocused('Escape');
    expect(railItem).toHaveFocus();
  });
});

import { defaultCardTitle } from '../cards/cardTypes';
import { closeCardsShowing } from '../cards/createCard';
import { createId } from '../ids/createId';

import type { Protocol, ProtocolNote } from '@odysseus/shared-schemas';

export const newNote = (): ProtocolNote => ({
  id: createId(),
  title: defaultCardTitle('note'),
  body: [],
});

export function removeNote(draft: Pick<Protocol, 'notes' | 'cards'>, noteId: string): void {
  draft.notes = draft.notes.filter(note => note.id !== noteId);
  closeCardsShowing(draft, noteId);
}

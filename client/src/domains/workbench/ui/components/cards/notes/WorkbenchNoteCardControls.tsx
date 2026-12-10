import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { removeNote } from '../../../../utils/notes/noteEdits';
import { WorkbenchCardRemoveButton } from '../../board/WorkbenchCardRemoveButton';

import type { NoteCard } from '@odysseus/shared-schemas';

interface WorkbenchNoteCardControlsProps {
  card: NoteCard;
}

export function WorkbenchNoteCardControls({ card }: WorkbenchNoteCardControlsProps) {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const title = useWorkbenchStore(
    state => state.protocol.notes.find(note => note.id === card.shows)?.title
  );
  if (title === undefined) return null;
  return (
    <WorkbenchCardRemoveButton
      type="note"
      buttonLabel="Remove this note"
      shownTitle={title}
      onRemove={() => updateProtocol(draft => removeNote(draft, card.shows))}
    />
  );
}

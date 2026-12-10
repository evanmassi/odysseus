import { useWorkbenchStore } from '../../../../stores/workbenchStore';

import { WorkbenchNotePanel } from './WorkbenchNotePanel';

import type { NoteCard } from '@odysseus/shared-schemas';

interface WorkbenchNoteCardPanelProps {
  card: NoteCard;
}

export function WorkbenchNoteCardPanel({ card }: WorkbenchNoteCardPanelProps) {
  const note = useWorkbenchStore(state =>
    state.protocol.notes.find(candidate => candidate.id === card.shows)
  );
  if (!note) {
    return (
      <p className="px-3 py-2 text-body-sm text-muted-foreground">
        The note this card showed is gone.
      </p>
    );
  }
  return <WorkbenchNotePanel note={note} />;
}

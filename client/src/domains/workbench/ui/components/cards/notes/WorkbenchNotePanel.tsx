import { lazy, Suspense } from 'react';

import { PanelEmptyState } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { CARD_ICONS } from '../../board/cardIcons';

import type { NotePart, ProtocolNote } from '@odysseus/shared-schemas';

const WorkbenchNoteEditor = lazy(() =>
  import('./WorkbenchNoteEditor').then(module => ({ default: module.WorkbenchNoteEditor }))
);

interface WorkbenchNotePanelProps {
  note: ProtocolNote;
}

export function WorkbenchNotePanel({ note }: WorkbenchNotePanelProps) {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const emptyState = (
    <PanelEmptyState
      icon={CARD_ICONS.note}
      message="Write a note"
      description="Click here and start typing; type { to quote a value"
    />
  );
  const saveBody = (body: NotePart[]) =>
    updateProtocol(draft => {
      const target = draft.notes.find(candidate => candidate.id === note.id);
      if (target) target.body = body;
    });

  return (
    <div>
      <Suspense fallback={note.body.length ? null : emptyState}>
        <WorkbenchNoteEditor body={note.body} emptyState={emptyState} onChange={saveBody} />
      </Suspense>
    </div>
  );
}

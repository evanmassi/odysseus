import { useCallback, useState } from 'react';

import { ConsolePanel, Divider, ScrollArea } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useFocusAfterRemoval } from '../../../hooks/useFocusAfterRemoval';
import { useLabMemoryFileActions } from '../../../hooks/useLabMemoryFileActions';
import { useProtocolFileActions } from '../../../hooks/useProtocolFileActions';
import { useUndoShortcuts } from '../../../hooks/useUndoShortcuts';
import { useUndoStepEnds } from '../../../hooks/useUndoStepEnds';
import { useWorkbenchAccount } from '../../../hooks/useWorkbenchAccount';
import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { WorkbenchBoard } from '../board/WorkbenchBoard';
import { WorkbenchCardRail } from '../board/WorkbenchCardRail';
import { WorkbenchPageBar } from '../board/WorkbenchPageBar';
import { WorkbenchFluorAddDialog } from '../fluors/WorkbenchFluorAddDialog';
import { WorkbenchNameTray } from '../tray/WorkbenchNameTray';

import { WorkbenchFileBar } from './WorkbenchFileBar';
import { WorkbenchTitleBar } from './WorkbenchTitleBar';

function WorkbenchShell() {
  const openedRevision = useWorkbenchStore(state => state.openedRevision);
  const [resolveDiscard, setResolveDiscard] = useState<(isConfirmed: boolean) => void>();

  const confirmDiscard = useCallback(
    () => new Promise<boolean>(resolve => setResolveDiscard(() => resolve)),
    []
  );

  const answerDiscard = (isConfirmed: boolean) => {
    resolveDiscard?.(isConfirmed);
    setResolveDiscard(undefined);
  };

  const { recentFiles, openFromPicker, openHandle, openUpload, startNew, save } =
    useProtocolFileActions(confirmDiscard);
  const { saveLabMemory, loadLabMemory } = useLabMemoryFileActions();
  const shellRef = useFocusAfterRemoval<HTMLDivElement>();
  useUndoShortcuts();
  useUndoStepEnds();

  return (
    <div ref={shellRef} className="flex min-h-0 flex-1 gap-4 px-4 pb-4 pt-3">
      <ScrollArea className="w-56 flex-none">
        <ConsolePanel intensity="soft" className="py-3">
          <WorkbenchCardRail />
        </ConsolePanel>
      </ScrollArea>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <WorkbenchTitleBar onSaveUnderId={() => void save(true)} />
          </div>
          <WorkbenchFileBar
            recentFiles={recentFiles}
            onNew={() => void startNew()}
            onOpenPicker={() => void openFromPicker()}
            onOpenRecent={handle => void openHandle(handle)}
            onOpenUpload={file => void openUpload(file)}
            onSave={asNewFile => void save(asNewFile)}
            onSaveLabMemory={saveLabMemory}
            onLoadLabMemory={file => void loadLabMemory(file)}
          />
        </div>
        <Divider tone="neutral" className="my-1" />
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="pr-2">
            <WorkbenchPageBar />
          </div>
          <ScrollArea className="min-h-0 flex-1 pr-2">
            <WorkbenchBoard key={openedRevision} />
          </ScrollArea>
        </div>
      </main>
      <WorkbenchNameTray />
      <WorkbenchFluorAddDialog />
      <ConfirmDialog
        isOpen={!!resolveDiscard}
        variant="warning"
        title="Unsaved changes"
        message="This protocol has unsaved changes. Discard them?"
        confirmText="Discard"
        onConfirm={() => answerDiscard(true)}
        onCancel={() => answerDiscard(false)}
      />
    </div>
  );
}

export function WorkbenchPage() {
  return useWorkbenchAccount() ? <WorkbenchShell /> : null;
}

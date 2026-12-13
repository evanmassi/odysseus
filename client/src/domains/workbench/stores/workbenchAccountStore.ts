import { create } from 'zustand';

import { notifications } from '@shared/utils/notifications';

import { afterPendingLeaves } from '../hooks/useFocusLeave';
import { RecoveryCopyService } from '../services/RecoveryCopyService';
import { WorkbenchAccountService } from '../services/WorkbenchAccountService';
import { readProtocolFile, writeCompactProtocolFile } from '../utils/protocolFile/protocolFile';
import { protocolFileName } from '../utils/protocolFile/protocolFileName';

import { useFluorAddStore } from './fluorAddStore';
import { openLabMemory, resetLabMemory } from './materialMemoryStore';
import { selectIsDirty, useWorkbenchStore } from './workbenchStore';

const RECOVERY_DELAY_MS = 250;

interface WorkbenchAccountState {
  userId: string | undefined;
  recoverySlot: string | undefined;
  openAccount: (userId: string) => Promise<void>;
  leaveAccount: (userId: string) => Promise<void>;
  discardAccount: (userId: string) => void;
}

let recoveryTimer: ReturnType<typeof setTimeout> | undefined;
let isOutOfSpace = false;

function writeRecoveryCopy(): void {
  recoveryTimer = undefined;
  const { recoverySlot } = useWorkbenchAccountStore.getState();
  const state = useWorkbenchStore.getState();
  if (!recoverySlot || state.newestRevision === 0) return;
  const outcome = RecoveryCopyService.save(recoverySlot, {
    fileText: writeCompactProtocolFile(state.protocol),
    fileName: state.fileName,
    downloadName: protocolFileName(state.protocol),
    isDirty: selectIsDirty(state),
    savedAt: Date.now(),
  });
  if (outcome === 'full' && !isOutOfSpace) {
    notifications.warning(
      "This browser is out of space, so unsaved work isn't being backed up. Save your protocol to a file."
    );
  }
  isOutOfSpace = outcome === 'full';
}

function finishPendingCopy(): void {
  if (recoveryTimer === undefined) return;
  clearTimeout(recoveryTimer);
  writeRecoveryCopy();
}

function restoreRecoveryCopy(recoverySlot: string): void {
  const copy = RecoveryCopyService.load(recoverySlot);
  if (!copy) return;
  try {
    useWorkbenchStore
      .getState()
      .openProtocol(readProtocolFile(copy.fileText), copy.fileName, !copy.isDirty);
  } catch {
    notifications.warning(
      'The last unsaved copy could not be restored, so a blank protocol is open.'
    );
  }
}

export const useWorkbenchAccountStore = create<WorkbenchAccountState>((set, get) => {
  const letGo = () => {
    clearTimeout(recoveryTimer);
    recoveryTimer = undefined;
    // PITFALL: the slot goes before the protocol does, so the blank protocol is never written over the saved copy.
    set({ userId: undefined, recoverySlot: undefined });
    resetLabMemory();
    useFluorAddStore.getState().close();
    useWorkbenchStore.getState().resetStore();
  };

  return {
    userId: undefined,
    recoverySlot: undefined,

    openAccount: async userId => {
      if (get().userId === userId) return;
      finishPendingCopy();
      letGo();
      set({ userId });
      await openLabMemory(userId);
      const recoverySlot = await RecoveryCopyService.openSlot(userId);
      if (get().userId !== userId) return;
      restoreRecoveryCopy(recoverySlot);
      set({ recoverySlot });
    },

    leaveAccount: async userId => {
      // PITFALL: boxes save what's typed as they leave the screen, just after the session ends; this waits for them.
      await afterPendingLeaves();
      if (get().userId !== userId) return;
      finishPendingCopy();
      letGo();
    },

    discardAccount: userId => {
      if (get().userId === userId) letGo();
    },
  };
});

useWorkbenchStore.subscribe(() => {
  if (!useWorkbenchAccountStore.getState().recoverySlot) return;
  clearTimeout(recoveryTimer);
  recoveryTimer = setTimeout(writeRecoveryCopy, RECOVERY_DELAY_MS);
});

window.addEventListener('pagehide', finishPendingCopy);

WorkbenchAccountService.connectStores(useWorkbenchAccountStore.getState());

import { useCallback, useEffect, useState } from 'react';

import { notifications } from '@shared/utils/notifications';

import { ProtocolFileService, type ProtocolFileHandle } from '../services/ProtocolFileService';
import { useMaterialMemoryStore } from '../stores/materialMemoryStore';
import { useWorkbenchAccountStore } from '../stores/workbenchAccountStore';
import { selectIsDirty, useWorkbenchStore } from '../stores/workbenchStore';
import { isTypingIn } from '../utils/dom/textEntry';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';
import { readProtocolFile, writeProtocolFile } from '../utils/protocolFile/protocolFile';
import { protocolFileName } from '../utils/protocolFile/protocolFileName';
import { WorkbenchFileError } from '../utils/protocolFile/workbenchFile';

import { afterPendingLeaves } from './useFocusLeave';

const LEARN_DELAY_MS = 250;

const fileOwner = () => {
  const { userId = '', recoverySlot = '' } = useWorkbenchAccountStore.getState();
  return { userId, recoverySlot };
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function finishTyping() {
  (document.activeElement as HTMLElement | null)?.blur();
  await afterPendingLeaves();
}

export function useProtocolFileActions(confirmDiscard: () => Promise<boolean>) {
  const [recentFiles, setRecentFiles] = useState<ProtocolFileHandle[]>([]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hasUnlearned = true;
    const learnMaterials = () => {
      if (!hasUnlearned || isTypingIn(document.activeElement)) return;
      hasUnlearned = false;
      const { items } = useWorkbenchStore.getState().protocol.materials;
      useMaterialMemoryStore.getState().learnFromMaterials(items);
    };
    const learnSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(learnMaterials, LEARN_DELAY_MS);
    };
    const unsubscribe = useWorkbenchStore.subscribe((state, previous) => {
      if (state.protocol.fluors !== previous.protocol.fluors) {
        useMaterialMemoryStore.getState().rememberFluors(state.protocol.fluors);
      }
      if (state.protocol.materials !== previous.protocol.materials) {
        hasUnlearned = true;
        learnSoon();
      }
    });
    useMaterialMemoryStore.getState().rememberFluors(useWorkbenchStore.getState().protocol.fluors);
    learnSoon();
    document.addEventListener('focusout', learnSoon);
    return () => {
      unsubscribe();
      document.removeEventListener('focusout', learnSoon);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    ProtocolFileService.recentFiles(fileOwner().userId)
      .then(setRecentFiles)
      .catch(() => setRecentFiles([]));
  }, []);

  const okToDiscard = useCallback(async () => {
    await finishTyping();
    return !selectIsDirty(useWorkbenchStore.getState()) || confirmDiscard();
  }, [confirmDiscard]);

  const openText = useCallback(
    async (text: string, fileName: string, handle?: ProtocolFileHandle) => {
      let protocol;
      try {
        protocol = readProtocolFile(text);
      } catch (error) {
        notifications.error(
          error instanceof WorkbenchFileError ? `${fileName}: ${error.message}` : errorText(error)
        );
        return;
      }
      if (!(await okToDiscard())) return;
      if (handle) setRecentFiles(await ProtocolFileService.remember(handle, fileOwner()));
      else await ProtocolFileService.forgetCurrentFile(fileOwner());
      useWorkbenchStore.getState().openProtocol(protocol, fileName);
    },
    [okToDiscard]
  );

  const openHandle = useCallback(
    async (handle: ProtocolFileHandle) => {
      try {
        const text = await ProtocolFileService.read(handle);
        if (text !== undefined) await openText(text, handle.name, handle);
      } catch (error) {
        notifications.error(`Could not open the file: ${errorText(error)}`);
      }
    },
    [openText]
  );

  const openFromPicker = useCallback(async () => {
    try {
      const handle = await ProtocolFileService.pickToOpen();
      if (handle) await openHandle(handle);
    } catch (error) {
      notifications.error(`Could not open the file: ${errorText(error)}`);
    }
  }, [openHandle]);

  const openUpload = useCallback(
    async (file: File) => openText(await file.text(), file.name),
    [openText]
  );

  const startNew = useCallback(async () => {
    if (!(await okToDiscard())) return;
    await ProtocolFileService.forgetCurrentFile(fileOwner());
    useWorkbenchStore.getState().openProtocol(blankProtocol(), '');
  }, [okToDiscard]);

  const save = useCallback(async (asNewFile: boolean) => {
    await finishTyping();
    const { protocol, markSaved } = useWorkbenchStore.getState();
    const suggestedName = protocolFileName(protocol);
    if (!ProtocolFileService.canSaveInPlace) {
      ProtocolFileService.download(suggestedName, writeProtocolFile(protocol));
      markSaved(suggestedName);
      return;
    }
    try {
      const current = asNewFile ? undefined : await ProtocolFileService.currentFile(fileOwner());
      const handle = current ?? (await ProtocolFileService.pickToSave(suggestedName));
      if (!handle) return;
      if (!(await ProtocolFileService.write(handle, writeProtocolFile(protocol)))) return;
      markSaved(handle.name);
      if (!current) setRecentFiles(await ProtocolFileService.remember(handle, fileOwner()));
    } catch (error) {
      notifications.error(`Could not save: ${errorText(error)}. Try Save as (Ctrl+Shift+S).`);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        void save(event.shiftKey);
      } else if (key === 'o' && !event.shiftKey && ProtocolFileService.canSaveInPlace) {
        event.preventDefault();
        void openFromPicker();
      }
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (selectIsDirty(useWorkbenchStore.getState())) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [openFromPicker, save]);

  return { recentFiles, openFromPicker, openHandle, openUpload, startNew, save };
}

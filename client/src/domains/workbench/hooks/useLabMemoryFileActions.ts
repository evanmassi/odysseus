import { useCallback } from 'react';

import { notifications } from '@shared/utils/notifications';

import { ProtocolFileService } from '../services/ProtocolFileService';
import { useLabMemoryStore } from '../stores/labMemoryStore';
import {
  labMemoryFileName,
  readLabMemoryFile,
  writeLabMemoryFile,
} from '../utils/materials/labMemoryFile';
import { WorkbenchFileError } from '../utils/protocolFile/workbenchFile';

export function saveLabMemory(): void {
  const { memory } = useLabMemoryStore.getState();
  ProtocolFileService.download(labMemoryFileName(new Date()), writeLabMemoryFile(memory));
}

export function useLabMemoryFileActions() {
  const loadLabMemory = useCallback(async (file: File) => {
    try {
      useLabMemoryStore.getState().loadMemory(readLabMemoryFile(await file.text()));
      notifications.success(`Lab memory loaded from ${file.name}`);
    } catch (error) {
      notifications.error(
        error instanceof WorkbenchFileError
          ? `${file.name}: ${error.message}`
          : `Could not read ${file.name}`
      );
    }
  }, []);

  return { saveLabMemory, loadLabMemory };
}

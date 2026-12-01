import { useCallback } from 'react';

import { notifications } from '@shared/utils/notifications';

import { ProtocolFileService } from '../services/ProtocolFileService';
import { useMaterialMemoryStore } from '../stores/materialMemoryStore';
import {
  labMemoryFileName,
  readLabMemoryFile,
  writeLabMemoryFile,
} from '../utils/materials/labMemoryFile';
import { WorkbenchFileError } from '../utils/protocolFile/workbenchFile';

export function useLabMemoryFileActions() {
  const saveLabMemory = useCallback(() => {
    const { memory } = useMaterialMemoryStore.getState();
    ProtocolFileService.download(labMemoryFileName(new Date()), writeLabMemoryFile(memory));
  }, []);

  const loadLabMemory = useCallback(async (file: File) => {
    try {
      useMaterialMemoryStore.getState().loadMemory(readLabMemoryFile(await file.text()));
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

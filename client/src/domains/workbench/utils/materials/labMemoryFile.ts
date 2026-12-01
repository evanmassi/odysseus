import {
  LAB_MEMORY_FILE_FORMAT,
  LAB_MEMORY_VERSION,
  labMemoryFileSchema,
  type LabMemory,
  type LabMemoryFile,
} from '@odysseus/shared-schemas';

import { readWorkbenchFile, workbenchFileText } from '../protocolFile/workbenchFile';

export function readLabMemoryFile(text: string): LabMemory {
  return readWorkbenchFile(text, {
    kind: 'lab memory',
    format: LAB_MEMORY_FILE_FORMAT,
    version: LAB_MEMORY_VERSION,
    schema: labMemoryFileSchema,
  }).memory;
}

export function writeLabMemoryFile(memory: LabMemory): string {
  const file: LabMemoryFile = {
    format: LAB_MEMORY_FILE_FORMAT,
    version: LAB_MEMORY_VERSION,
    savedAt: new Date().toISOString(),
    memory,
  };
  return workbenchFileText(file);
}

export const labMemoryFileName = (savedOn: Date) =>
  `lab-memory-${savedOn.toLocaleDateString('en-CA')}.json`;

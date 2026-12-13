import {
  normalizePlateMap,
  PROTOCOL_FILE_FORMAT,
  PROTOCOL_FILE_VERSION,
  protocolFileSchema,
  type Protocol,
  type ProtocolFile,
} from '@odysseus/shared-schemas';

import { normalizeStepLevels } from '../steps/stepOrder';

import { readWorkbenchFile, workbenchFileText } from './workbenchFile';

export function readProtocolFile(text: string): Protocol {
  const { protocol } = readWorkbenchFile(text, {
    kind: 'protocol',
    format: PROTOCOL_FILE_FORMAT,
    version: PROTOCOL_FILE_VERSION,
    schema: protocolFileSchema,
  });
  for (const plateMap of protocol.plateMaps) normalizePlateMap(plateMap);
  for (const page of protocol.pages) page.steps = normalizeStepLevels(page.steps);
  return protocol;
}

function protocolFileOf(protocol: Protocol): ProtocolFile {
  return {
    format: PROTOCOL_FILE_FORMAT,
    version: PROTOCOL_FILE_VERSION,
    savedAt: new Date().toISOString(),
    protocol,
  };
}

export function writeProtocolFile(protocol: Protocol): string {
  return workbenchFileText(protocolFileOf(protocol));
}

export function writeCompactProtocolFile(protocol: Protocol): string {
  return JSON.stringify(protocolFileOf(protocol));
}

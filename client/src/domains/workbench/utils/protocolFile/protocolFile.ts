import {
  normalizePlateMap,
  PROTOCOL_FILE_FORMAT,
  PROTOCOL_FILE_VERSION,
  protocolFileSchema,
  type Protocol,
  type ProtocolFile,
} from '@odysseus/shared-schemas';

import { readWorkbenchFile, workbenchFileText } from './workbenchFile';

export function readProtocolFile(text: string): Protocol {
  const { protocol } = readWorkbenchFile(text, {
    kind: 'protocol',
    format: PROTOCOL_FILE_FORMAT,
    version: PROTOCOL_FILE_VERSION,
    schema: protocolFileSchema,
  });
  for (const plateMap of protocol.plateMaps) normalizePlateMap(plateMap);
  return protocol;
}

export function writeProtocolFile(protocol: Protocol): string {
  const file: ProtocolFile = {
    format: PROTOCOL_FILE_FORMAT,
    version: PROTOCOL_FILE_VERSION,
    savedAt: new Date().toISOString(),
    protocol,
  };
  return workbenchFileText(file);
}

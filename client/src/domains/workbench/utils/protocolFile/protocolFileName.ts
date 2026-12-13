import { experimentId } from './experimentId';

import type { Protocol } from '@odysseus/shared-schemas';

export const protocolFileName = (protocol: Protocol) => `${experimentId(protocol)}.json`;

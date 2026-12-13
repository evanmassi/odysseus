import { removeFlowCytometryPanel } from '../flowCytometry/flowCytometryPanel';
import { removeNote } from '../notes/noteEdits';
import { removePlateMap } from '../plateMap/plateMapEdits';

import type { Protocol, ProtocolCardType } from '@odysseus/shared-schemas';

export type RemovableType = 'plateMap' | 'flowCytometryPanel' | 'note';

const REMOVAL: Record<RemovableType, { title: string; what: string }> = {
  plateMap: {
    title: 'Remove plate map',
    what: 'with everything in it and the stains painted on it',
  },
  flowCytometryPanel: {
    title: 'Remove panel',
    what: 'with its markers and stains, and its stains come off the plates',
  },
  note: {
    title: 'Remove note',
    what: 'with everything written in it',
  },
};

export const removalTitle = (type: RemovableType): string => REMOVAL[type].title;

export const removalMessage = (type: RemovableType, label: string): string =>
  `"${label}" will be permanently removed, ${REMOVAL[type].what}. Cards showing it close.`;

const REMOVERS: Readonly<Record<RemovableType, (draft: Protocol, shownId: string) => void>> = {
  plateMap: removePlateMap,
  flowCytometryPanel: removeFlowCytometryPanel,
  note: removeNote,
};

export const isRemovable = (type: ProtocolCardType): type is RemovableType => type in REMOVERS;

export const removePermanently = (draft: Protocol, type: RemovableType, shownId: string): void =>
  REMOVERS[type](draft, shownId);

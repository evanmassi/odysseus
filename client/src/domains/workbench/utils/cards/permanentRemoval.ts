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

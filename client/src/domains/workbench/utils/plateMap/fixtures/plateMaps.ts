import { newPlateMap } from '../plateMapEdits';

import type { ShownPlateMap } from '../shownPlateMap';
import type { PlateMap } from '@odysseus/shared-schemas';

export const plateMapWith = (content: Partial<PlateMap>): PlateMap => ({
  ...newPlateMap(),
  id: 'map',
  ...content,
});

export const shownPlateMapWith = (content: Partial<ShownPlateMap>): ShownPlateMap => ({
  ...plateMapWith({}),
  side: 'assay',
  activeTabId: '',
  showsReplicatesAsOne: false,
  ...content,
});

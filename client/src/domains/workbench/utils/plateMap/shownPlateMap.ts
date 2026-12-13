import type { PlateMap, PlateMapCard } from '@odysseus/shared-schemas';

export type PlateMapDisplay = Pick<PlateMapCard, 'side' | 'activeTabId' | 'showsReplicatesAsOne'>;

export type ShownPlateMap = PlateMap & PlateMapDisplay;

export const shownPlateMap = (plateMap: PlateMap, card: PlateMapCard): ShownPlateMap => ({
  ...plateMap,
  side: card.side,
  activeTabId: card.activeTabId,
  showsReplicatesAsOne: card.showsReplicatesAsOne,
});

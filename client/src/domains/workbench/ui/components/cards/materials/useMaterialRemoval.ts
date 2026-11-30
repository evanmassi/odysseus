import { useEffect, useRef, useState } from 'react';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { kitPartsOf, tablePeers } from '../../../../utils/materials/materialKits';

import type { MaterialItem, ProtocolMaterials } from '@odysseus/shared-schemas';

interface TakenMaterial {
  item: MaterialItem;
  index: number;
}

export interface RemovedMaterial {
  item: MaterialItem;
  partCount: number;
  isFromSetAside: boolean;
  verb: 'Set aside' | 'Removed';
  placeIndex: number;
  taken: readonly TakenMaterial[];
}

const UNDO_WINDOW_MS = 8000;

export function useMaterialRemoval(onRestored: (id: string) => void) {
  const items = useWorkbenchStore(state => state.protocol.materials.items);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const updateMaterials = (recipe: (materials: ProtocolMaterials) => void) =>
    updateProtocol(draft => recipe(draft.materials));
  const [removed, setRemoved] = useState<RemovedMaterial>();
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  const leaveUndo = (entry: RemovedMaterial) => {
    clearTimeout(timer.current);
    setRemoved(entry);
    timer.current = setTimeout(() => setRemoved(undefined), UNDO_WINDOW_MS);
  };

  const takenWith = (item: MaterialItem): TakenMaterial[] =>
    [item, ...kitPartsOf(items, item.id)].map(taken => ({
      item: taken,
      index: items.indexOf(taken),
    }));

  const setAsideOf = (ids: ReadonlySet<string>, isSetAside: boolean) =>
    updateMaterials(draft => {
      for (const target of draft.items) if (ids.has(target.id)) target.isSetAside = isSetAside;
    });

  const setAside = (item: MaterialItem) => {
    const taken = takenWith(item);
    leaveUndo({
      item,
      partCount: taken.length - 1,
      isFromSetAside: false,
      verb: 'Set aside',
      placeIndex: tablePeers(items, item).indexOf(item),
      taken,
    });
    setAsideOf(new Set(taken.map(entry => entry.item.id)), true);
  };

  const remove = (item: MaterialItem) => {
    const peers = item.isSetAside
      ? items.filter(other => other.isSetAside)
      : tablePeers(items, item);
    const taken = takenWith(item);
    const takenIds = new Set(taken.map(entry => entry.item.id));
    leaveUndo({
      item,
      partCount: taken.length - 1,
      isFromSetAside: item.isSetAside,
      verb: 'Removed',
      placeIndex: peers.indexOf(item),
      taken,
    });
    updateMaterials(draft => {
      draft.items = draft.items.filter(candidate => !takenIds.has(candidate.id));
    });
  };

  const restoreSetAside = (item: MaterialItem) => {
    setAsideOf(new Set([item.id, ...kitPartsOf(items, item.id).map(part => part.id)]), false);
    onRestored(item.id);
  };

  const undo = () => {
    if (!removed) return;
    clearTimeout(timer.current);
    setRemoved(undefined);
    if (removed.verb === 'Set aside') {
      setAsideOf(new Set(removed.taken.map(entry => entry.item.id)), false);
      return;
    }
    updateMaterials(draft => {
      for (const { item, index } of [...removed.taken].sort((a, b) => a.index - b.index)) {
        draft.items.splice(Math.min(index, draft.items.length), 0, item);
      }
    });
  };

  return { removed, setAside, remove, restoreSetAside, undo };
}

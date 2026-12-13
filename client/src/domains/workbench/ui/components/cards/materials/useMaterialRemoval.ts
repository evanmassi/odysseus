import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { restoreMaterial } from '../../../../utils/materials/materialItems';
import { kitPartsOf } from '../../../../utils/materials/materialKits';

import type { MaterialItem } from '@odysseus/shared-schemas';

export function useMaterialRemoval(onRestored: (id: string) => void) {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);

  const setAside = (item: MaterialItem) =>
    updateProtocol(draft => {
      const listed = draft.materials.items.find(candidate => candidate.id === item.id);
      if (listed) listed.isSetAside = true;
    });

  const remove = (item: MaterialItem) =>
    updateProtocol(draft => {
      const parts = new Set(kitPartsOf(draft.materials.items, item.id));
      draft.materials.items = draft.materials.items.filter(
        candidate => candidate.id !== item.id && !parts.has(candidate)
      );
    });

  const restoreSetAside = (item: MaterialItem) => {
    updateProtocol(draft => restoreMaterial(draft, item.id));
    onRestored(item.id);
  };

  return { setAside, remove, restoreSetAside };
}

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { kitPartsOf } from '../../../../utils/materials/materialKits';

import type { MaterialItem, ProtocolMaterials } from '@odysseus/shared-schemas';

export function useMaterialRemoval(onRestored: (id: string) => void) {
  const items = useWorkbenchStore(state => state.protocol.materials.items);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const updateMaterials = (recipe: (materials: ProtocolMaterials) => void) =>
    updateProtocol(draft => recipe(draft.materials));

  const idsWithParts = (item: MaterialItem) =>
    new Set([item.id, ...kitPartsOf(items, item.id).map(part => part.id)]);

  const setAsideOf = (ids: ReadonlySet<string>, isSetAside: boolean) =>
    updateMaterials(draft => {
      for (const target of draft.items) if (ids.has(target.id)) target.isSetAside = isSetAside;
    });

  const setAside = (item: MaterialItem) => setAsideOf(idsWithParts(item), true);

  const remove = (item: MaterialItem) => {
    const ids = idsWithParts(item);
    updateMaterials(draft => {
      draft.items = draft.items.filter(candidate => !ids.has(candidate.id));
    });
  };

  const restoreSetAside = (item: MaterialItem) => {
    setAsideOf(idsWithParts(item), false);
    onRestored(item.id);
  };

  return { setAside, remove, restoreSetAside };
}

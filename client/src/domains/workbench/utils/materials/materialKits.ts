import { KITS_GROUP } from './materialCatalog';
import { findMaterial, listedMaterials } from './materialLookup';
import { LOT_FIELD } from './materialLots';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export const KIT_PARTS_LABEL = 'Parts';

export const isKit = (item: MaterialItem): boolean => item.group === KITS_GROUP && !item.kitId;

export const kitIdsOf = (items: readonly MaterialItem[]): ReadonlySet<string> =>
  new Set(items.filter(isKit).map(item => item.id));

export const isKitPart = (item: MaterialItem, kitIds: ReadonlySet<string>): boolean =>
  !!item.kitId && kitIds.has(item.kitId);

export const kitPartsOf = (items: readonly MaterialItem[], kitId: string): MaterialItem[] =>
  items.filter(item => item.kitId === kitId);

export function tablePeers(items: readonly MaterialItem[], item: MaterialItem): MaterialItem[] {
  const kitIds = kitIdsOf(items);
  const isPart = isKitPart(item, kitIds);
  return items.filter(
    other =>
      !other.isSetAside &&
      (isPart
        ? other.kitId === item.kitId
        : other.group === item.group && !isKitPart(other, kitIds))
  );
}

export const kitTargetsOf = (
  protocol: Pick<Protocol, 'materials'>
): Array<{ value: string; label: string }> =>
  listedMaterials(protocol)
    .filter(isKit)
    .map(kit => ({ value: kit.id, label: `${kit.name} · ${KIT_PARTS_LABEL}` }));

export const inheritedKitLot = (part: MaterialItem, kit: MaterialItem | undefined): string =>
  (part.values[LOT_FIELD] ?? '').trim() ? '' : (kit?.values[LOT_FIELD] ?? '').trim();

export function moveIntoKit(draft: Pick<Protocol, 'materials'>, itemId: string, kitId: string) {
  const { items } = draft.materials;
  const kit = items.find(candidate => candidate.id === kitId);
  const item = items.find(candidate => candidate.id === itemId);
  const hasParts = items.some(other => other.kitId === itemId);
  if (!kit || !isKit(kit) || !item || itemId === kitId || hasParts) return;
  item.kitId = kitId;
  const others = items.filter(candidate => candidate !== item);
  const lastPlace = others.reduce(
    (last, candidate, index) =>
      candidate.id === kitId || candidate.kitId === kitId ? index : last,
    -1
  );
  others.splice(lastPlace + 1, 0, item);
  draft.materials.items = others;
}

export function addKitPart(
  draft: Pick<Protocol, 'materials'>,
  kitId: string,
  name: string,
  createMaterial: (name: string) => MaterialItem
): string {
  const kitIds = kitIdsOf(draft.materials.items);
  const loose = listedMaterials(draft).filter(item => !isKit(item) && !isKitPart(item, kitIds));
  const existing = findMaterial(loose, name);
  const part = existing ?? createMaterial(name);
  if (!existing) draft.materials.items.push(part);
  moveIntoKit(draft, part.id, kitId);
  return part.id;
}

import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { KITS_GROUP } from './materialCatalog';
import { findMaterial, listedMaterials } from './materialLookup';
import { LOT_FIELD } from './materialLots';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export const KIT_PARTS_LABEL = 'Parts';
const CATALOG_FIELD = 'catalog';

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

export const kitMemoryKey = (kit: MaterialItem): string =>
  normalizeMaterialKey((kit.values[CATALOG_FIELD] ?? '').trim() || kit.name);

const COPY_NUMBERS = [2, 3, 4, 5, 6, 7, 8, 9];

function ownPartName(
  draft: Pick<Protocol, 'materials'>,
  name: string,
  kitLabel: string
): string | undefined {
  const isListed = (candidate: string) => !!findMaterial(listedMaterials(draft), candidate);
  if (!isListed(name)) return name;
  const labeled = name.toLowerCase().startsWith(kitLabel.toLowerCase())
    ? []
    : [`${kitLabel} ${name}`];
  return [...labeled, ...COPY_NUMBERS.map(number => `${name} ${number}`)].find(
    candidate => !isListed(candidate)
  );
}

export function addUsualParts(
  draft: Pick<Protocol, 'materials'>,
  kitId: string,
  kitLabel: string,
  parts: readonly MaterialItem[]
): string[] {
  const added: string[] = [];
  for (const part of parts) {
    const name = ownPartName(draft, part.name, kitLabel);
    if (!name) continue;
    part.name = name;
    draft.materials.items.push(part);
    moveIntoKit(draft, part.id, kitId);
    added.push(part.id);
  }
  return added;
}

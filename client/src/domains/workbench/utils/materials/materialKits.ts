import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { LOT_FIELD } from './materialCatalog';
import { restoreNamed } from './materialItems';
import { findMaterial, isKit, isKitPart, kitIdsOf, listedMaterials } from './materialLookup';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export const KIT_PARTS_LABEL = 'Parts';
const CATALOG_FIELD = 'catalog';

export const kitPartsOf = (items: readonly MaterialItem[], kitId: string): MaterialItem[] =>
  items.filter(item => item.kitId === kitId);

export const kitTargetsOf = (
  protocol: Pick<Protocol, 'materials'>
): Array<{ value: string; label: string }> =>
  listedMaterials(protocol)
    .filter(isKit)
    .map(kit => ({ value: kit.id, label: `${kit.name} · ${KIT_PARTS_LABEL}` }));

const hasOwnLot = (part: MaterialItem): boolean =>
  !!part.instances?.rows.length || !!(part.values[LOT_FIELD] ?? '').trim();

export const inheritedKitLot = (part: MaterialItem, kit: MaterialItem | undefined): string =>
  hasOwnLot(part) ? '' : (kit?.values[LOT_FIELD] ?? '').trim();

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
  draft: Pick<Protocol, 'cards' | 'materials'>,
  kitId: string,
  name: string,
  createMaterial: (name: string) => MaterialItem
): string {
  const { items } = draft.materials;
  const kitIds = kitIdsOf(items);
  const isLoose = (item: MaterialItem) => !isKit(item) && !isKitPart(item, kitIds);
  const addNamed = (): MaterialItem => {
    const created = createMaterial(name);
    const candidates = items.filter(item => isLoose(item) || item.kitId === kitId);
    const restored = restoreNamed(draft, candidates, name, created);
    if (!restored) items.push(created);
    return restored ?? created;
  };
  const part = findMaterial(listedMaterials(draft).filter(isLoose), name) ?? addNamed();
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
  draft: Pick<Protocol, 'cards' | 'materials'>,
  kitId: string,
  kitLabel: string,
  parts: readonly MaterialItem[]
): string[] {
  const added: string[] = [];
  for (const part of parts) {
    const ownParts = kitPartsOf(draft.materials.items, kitId);
    const restored = restoreNamed(draft, ownParts, `${kitLabel} ${part.name}`, part);
    if (restored) {
      added.push(restored.id);
      continue;
    }
    const name = ownPartName(draft, part.name, kitLabel);
    if (!name) continue;
    part.name = name;
    draft.materials.items.push(part);
    moveIntoKit(draft, part.id, kitId);
    added.push(part.id);
  }
  return added;
}

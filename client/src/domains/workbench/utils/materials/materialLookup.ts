import { normalizeMaterialKey, withLatinLetters } from '@odysseus/shared-schemas';

import { KITS_GROUP, SHORT_NAME_FIELD } from './materialCatalog';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const INNERMOST_NOTE = /\([^()]*\)/;

export function nameWithoutNotes(name: string): string {
  let bare = name;
  while (INNERMOST_NOTE.test(bare)) bare = bare.replace(INNERMOST_NOTE, ' ');
  return bare.replace(/\s+/g, ' ').trim();
}

const withoutNotes = (name: string) => normalizeMaterialKey(nameWithoutNotes(name));

export function findNamed<Item>(
  items: readonly Item[],
  name: string,
  nameOf: (item: Item) => string
): Item | undefined {
  const key = normalizeMaterialKey(name);
  const bare = withoutNotes(name);
  if (!key) return undefined;
  return (
    items.find(item => normalizeMaterialKey(nameOf(item)) === key) ??
    (bare ? items.find(item => withoutNotes(nameOf(item)) === bare) : undefined)
  );
}

export const shortNameOf = (item: MaterialItem): string =>
  item.shownFields.includes(SHORT_NAME_FIELD) ? (item.values[SHORT_NAME_FIELD] ?? '').trim() : '';

export const displayNameOf = (item: MaterialItem): string => shortNameOf(item) || item.name.trim();

const ALPHABETICAL = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export const byMaterialName = (a: MaterialItem, b: MaterialItem): number =>
  ALPHABETICAL.compare(withLatinLetters(a.name.trim()), withLatinLetters(b.name.trim()));

export const findMaterial = (
  materials: readonly MaterialItem[],
  name: string
): MaterialItem | undefined =>
  findNamed(materials, name, item => item.name) ??
  findNamed(materials.filter(shortNameOf), name, shortNameOf);

export const isKit = (item: MaterialItem): boolean => item.group === KITS_GROUP && !item.kitId;

export const kitIdsOf = (items: readonly MaterialItem[]): ReadonlySet<string> =>
  new Set(items.filter(isKit).map(item => item.id));

export const isKitPart = (item: MaterialItem, kitIds: ReadonlySet<string>): boolean =>
  !!item.kitId && kitIds.has(item.kitId);

export function setAsideIdsOf(items: readonly MaterialItem[]): ReadonlySet<string> {
  const setAsideKitIds = kitIdsOf(items.filter(item => item.isSetAside));
  return new Set(
    items.filter(item => item.isSetAside || isKitPart(item, setAsideKitIds)).map(item => item.id)
  );
}

export function looseMaterials(items: readonly MaterialItem[]): MaterialItem[] {
  const kitIds = kitIdsOf(items);
  const setAsideIds = setAsideIdsOf(items);
  return items.filter(item => !setAsideIds.has(item.id) && !isKitPart(item, kitIds));
}

export function listedMaterials(protocol: {
  materials: { items: readonly MaterialItem[] };
}): MaterialItem[] {
  const { items } = protocol.materials;
  const setAsideIds = setAsideIdsOf(items);
  return items.filter(item => !setAsideIds.has(item.id) && item.name.trim());
}

export const SET_ASIDE_IN_MATERIALS = 'set aside in Materials';
export const REMOVED_FROM_MATERIALS = 'removed from Materials';

export const goneFromMaterials = (items: readonly MaterialItem[], materialId: string): string =>
  setAsideIdsOf(items).has(materialId) ? SET_ASIDE_IN_MATERIALS : REMOVED_FROM_MATERIALS;

export const materialsById = (items: readonly MaterialItem[]): Map<string, MaterialItem> =>
  new Map(items.map(item => [item.id, item]));

export const materialNamed = (
  protocol: Pick<Protocol, 'materials'>,
  name: string
): MaterialItem | undefined => findMaterial(listedMaterials(protocol), name);

export function unfoldGroup(draft: Pick<Protocol, 'cards'>, group: string): void {
  for (const card of draft.cards) {
    if (card.type === 'materials') {
      card.foldedGroups = card.foldedGroups.filter(folded => folded !== group);
    }
  }
}

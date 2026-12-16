import { normalizeMaterialKey, withGreekLetters } from '@odysseus/shared-schemas';

import { createId } from '../ids/createId';

import { instanceListOf, canListInstances } from './instanceLists';
import {
  INSTANCE_VALUE_FIELDS,
  INTERNAL_ID_FIELD,
  LOT_FIELD,
  SOURCE_ID_FIELD,
  customField,
  isPlaceholder,
} from './materialCatalog';
import { findNamed, listedMaterials, nameWithoutNotes } from './materialLookup';

import type { FieldChoice } from './materialSectionFields';
import type {
  FieldDefinition,
  LabMemory,
  MaterialItem,
  MaterialInstance,
  MaterialInstances,
  Protocol,
  RememberedInstance,
} from '@odysseus/shared-schemas';

type Values = Readonly<Record<string, string>>;

export type ListedMaterial = MaterialItem & { instances: MaterialInstances };

const VIAL_LOT_FIELD = 'lot-vial';
const INSTANCE_KEY_OF_MATERIAL_KEY: Readonly<Record<string, string>> = {
  [LOT_FIELD]: VIAL_LOT_FIELD,
};

export const INSTANCE_KEYS: readonly string[] = [LOT_FIELD, INTERNAL_ID_FIELD, SOURCE_ID_FIELD];

const keyTextIn = (values: Values, key: string) => {
  const text = values[key]?.trim() ?? '';
  return isPlaceholder(text) ? '' : text;
};

const keyIn = (values: Values, key: string) => normalizeMaterialKey(keyTextIn(values, key));

export const hasInstanceKey = (values: Values): boolean =>
  INSTANCE_KEYS.some(key => keyIn(values, key));

export const instanceKeyName = (values: Values): string =>
  INSTANCE_KEYS.map(key => keyTextIn(values, key)).find(Boolean) ?? '';

export const isSameInstance = (a: Values, b: Values): boolean =>
  INSTANCE_KEYS.some(key => {
    const own = keyIn(a, key);
    return !!own && own === keyIn(b, key);
  });

export const rememberedInstancesOf = (
  memory: Pick<LabMemory, 'instances'>,
  item: Pick<MaterialItem, 'name'>
): readonly RememberedInstance[] => memory.instances[normalizeMaterialKey(item.name)] ?? [];

export const rememberedInstanceWith = (
  remembered: readonly RememberedInstance[],
  key: string,
  value: string
): RememberedInstance | undefined => {
  const wanted = normalizeMaterialKey(value);
  return wanted ? remembered.find(entry => keyIn(entry.values, key) === wanted) : undefined;
};

export const hasInstances = (item: MaterialItem): item is ListedMaterial => !!item.instances;

export const instanceIdsOf = (values: Values): string[] =>
  [INTERNAL_ID_FIELD, SOURCE_ID_FIELD].flatMap(key => {
    const id = values[key]?.trim();
    return id ? [id] : [];
  });

function instanceIdOf(values: Values): { label: string; id: string } | undefined {
  const internalId = values[INTERNAL_ID_FIELD]?.trim();
  if (internalId) return { label: 'ID', id: internalId };
  const sourceId = values[SOURCE_ID_FIELD]?.trim();
  return sourceId ? { label: 'Source ID', id: sourceId } : undefined;
}

export function instanceIdFact(values: Values): string | undefined {
  const found = instanceIdOf(values);
  return found && `${found.label} ${found.id}`;
}

export function instanceListName(material: MaterialItem): string {
  const label = material.instances?.label.trim();
  return label ? label : instanceListOf(material).label;
}

export const instanceTargetsOf = (
  protocol: Pick<Protocol, 'materials'>
): Array<{ value: string; label: string }> =>
  listedMaterials(protocol)
    .filter(canListInstances)
    .map(item => ({ value: item.id, label: `${item.name} · ${instanceListName(item)}` }));

export const instanceFields = (item: ListedMaterial): FieldDefinition[] => [
  ...instanceListOf(item).fields,
  ...item.instances.customFields,
];

export function instanceColumns(item: ListedMaterial): FieldDefinition[] {
  const fields = instanceFields(item);
  return item.instances.shownFields.flatMap(key => fields.filter(field => field.key === key));
}

export function startInstances(
  item: MaterialItem,
  startingFields: readonly string[],
  learned: readonly FieldDefinition[]
): void {
  item.instances ??= {
    label: instanceListOf(item).label,
    shownFields: [...startingFields],
    customFields: learned
      .filter(definition => startingFields.includes(definition.key))
      .map(definition => ({ ...definition })),
    rows: [],
  };
}

export function addInstance(
  item: ListedMaterial,
  name: string,
  recalled?: Pick<MaterialInstance, 'values' | 'units'>
): MaterialInstance {
  const instance: MaterialInstance = {
    id: createId(),
    name: withGreekLetters(name.trim()),
    values: { ...recalled?.values },
    units: { ...recalled?.units },
  };
  item.instances.rows.push(instance);
  showFilledFields(item, instance.values);
  return instance;
}

function showFilledFields(item: ListedMaterial, values: Values): void {
  const keys = new Set(instanceFields(item).map(field => field.key));
  const { shownFields } = item.instances;
  for (const [key, value] of Object.entries(values)) {
    if (value.trim() && keys.has(key) && !shownFields.includes(key)) shownFields.push(key);
  }
}

export function recallInstance(
  item: ListedMaterial,
  remembered: Pick<MaterialInstance, 'name' | 'values' | 'units'>
): void {
  const listed = findNamed(item.instances.rows, remembered.name, row => row.name);
  if (!listed) {
    addInstance(item, remembered.name, remembered);
    return;
  }
  const blanks = Object.entries(remembered.values).filter(([key]) => !listed.values[key]?.trim());
  for (const [key, value] of blanks) {
    listed.values[key] = value;
    if (remembered.units[key]) listed.units[key] = remembered.units[key];
  }
  showFilledFields(item, Object.fromEntries(blanks));
}

export function addInstancesNamed(
  item: MaterialItem,
  names: readonly string[],
  startingFields: readonly string[],
  learned: readonly FieldDefinition[]
): void {
  startInstances(item, startingFields, learned);
  if (!hasInstances(item)) return;
  for (const name of names) {
    if (name.trim() && !findNamed(item.instances.rows, name, row => row.name))
      addInstance(item, name);
  }
}

export function instanceFieldChoices(
  item: ListedMaterial,
  learned: readonly FieldDefinition[]
): FieldChoice[] {
  const own = instanceFields(item);
  const remembered = learned.filter(definition => !own.some(field => field.key === definition.key));
  return [...own, ...remembered].map(definition => ({
    definition,
    isShown: item.instances.shownFields.includes(definition.key),
  }));
}

export function toggleInstanceField(
  item: ListedMaterial,
  key: string,
  learned: readonly FieldDefinition[]
): void {
  const { instances } = item;
  if (instances.shownFields.includes(key)) {
    instances.shownFields = instances.shownFields.filter(shown => shown !== key);
    return;
  }
  const remembered = learned.find(definition => definition.key === key);
  const isOwn = instanceFields(item).some(field => field.key === key);
  if (!isOwn && remembered) instances.customFields.push({ ...remembered });
  if (isOwn || remembered) instances.shownFields.push(key);
}

export function addCustomInstanceField(instances: MaterialInstances, label: string): void {
  const definition = customField(label);
  if (!instances.customFields.some(custom => custom.key === definition.key)) {
    instances.customFields.push(definition);
  }
  if (!instances.shownFields.includes(definition.key)) instances.shownFields.push(definition.key);
}

export function writeInstanceField(
  instances: MaterialInstances,
  instance: MaterialInstance,
  key: string,
  value: string
): void {
  if (!value.trim()) {
    delete instance.values[key];
    return;
  }
  instance.values[key] = value;
  if (!instances.shownFields.includes(key)) instances.shownFields.push(key);
}

export interface KnownInstanceMatch {
  material: MaterialItem;
  instance: MaterialInstance;
}

export const namedInstancesOf = (material: MaterialItem): MaterialInstance[] =>
  (material.instances?.rows ?? []).filter(instance => instance.name.trim());

export function instancesIn(protocol: Pick<Protocol, 'materials'>): KnownInstanceMatch[] {
  return listedMaterials(protocol).flatMap(material =>
    namedInstancesOf(material).map(instance => ({ material, instance }))
  );
}

export const instanceValueFields = ({
  material,
  instance,
}: KnownInstanceMatch): FieldDefinition[] => {
  const shownKeys = new Set(
    (hasInstances(material) ? instanceColumns(material) : []).map(column => column.key)
  );
  return INSTANCE_VALUE_FIELDS.filter(
    ({ key }) => shownKeys.has(key) || instance.values[key]?.trim()
  );
};

export const findInstance = (
  matches: readonly KnownInstanceMatch[],
  name: string
): KnownInstanceMatch | undefined => findNamed(matches, name, match => match.instance.name);

export const materialInstanceName = ({ material, instance }: KnownInstanceMatch): string =>
  `${nameWithoutNotes(material.name)} ${instance.name.trim()}`;

export function instanceSubjectNames(
  protocol: Pick<Protocol, 'materials'>
): (match: KnownInstanceMatch) => string {
  const uses = new Map<string, number>();
  for (const { instance } of instancesIn(protocol)) {
    const key = normalizeMaterialKey(instance.name);
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  return ({ material, instance }) => {
    const name = instance.name.trim();
    const isShared = (uses.get(normalizeMaterialKey(name)) ?? 0) > 1;
    return isShared ? materialInstanceName({ material, instance }) : name;
  };
}

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

function isSaidBy(name: string, part: string): boolean {
  const named = new Set(wordsOf(name));
  const words = wordsOf(part);
  return words.length > 0 && words.every(word => named.has(word));
}

function instanceSummary({ material, instance }: KnownInstanceMatch): string {
  const materialName = material.name.trim();
  const found = instanceIdOf(instance.values);
  const lot = instance.values[VIAL_LOT_FIELD]?.trim();
  return [
    !isSaidBy(instance.name, materialName) && materialName,
    found && !isSaidBy(instance.name, found.id) && `${found.label} ${found.id}`,
    lot && `Lot ${lot}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export type InstanceSummaries = Readonly<Record<string, string>>;

export const instanceSummaries = (protocol: Pick<Protocol, 'materials'>): InstanceSummaries =>
  Object.fromEntries(
    instancesIn(protocol).map(match => [match.instance.id, instanceSummary(match)])
  );

export function materialIdsInUse(protocol: Protocol): string[] {
  const ids = [
    ...protocol.materials.items.flatMap(item => [
      item.recipe.length ? item.id : [],
      item.kitId ?? [],
      ...item.recipe.map(line => line.materialId),
    ]),
    ...protocol.values.rows.map(row => ('materialId' in row ? row.materialId : [])),
    ...protocol.calculations.items.map(item => item.materialId ?? []),
    ...Object.values(protocol.series).map(series =>
      'materialId' in series ? (series.materialId ?? []) : []
    ),
    ...protocol.flowCytometryPanels.flatMap(panel => [
      panel.buffer ?? [],
      ...panel.markers.flatMap(marker => [marker.materialId, marker.secondary?.materialId ?? []]),
      ...panel.stains.flatMap(stain => [
        ...stain.plus.map(extra => extra.materialId),
        ...Object.values(stain.buffers ?? {}),
      ]),
    ]),
  ].flat();
  return [...new Set(ids)].sort();
}

export function moveIntoInstances(
  draft: Protocol,
  itemId: string,
  targetId: string
): string | undefined {
  const target = listedMaterials(draft).find(candidate => candidate.id === targetId);
  const item = draft.materials.items.find(candidate => candidate.id === itemId);
  if (!target || !hasInstances(target) || !item || itemId === targetId) return undefined;
  if (materialIdsInUse(draft).includes(itemId)) return undefined;
  const instanceKeys = new Set(instanceFields(target).map(field => field.key));
  const carried = Object.entries(item.values).flatMap(([key, value]) => {
    const instanceKey = instanceKeys.has(key) ? key : INSTANCE_KEY_OF_MATERIAL_KEY[key];
    return value.trim() && instanceKey && instanceKeys.has(instanceKey)
      ? [[key, instanceKey] as const]
      : [];
  });
  draft.materials.items = draft.materials.items.filter(candidate => candidate.id !== itemId);
  const listed = findNamed(target.instances.rows, item.name, row => row.name);
  if (listed) return listed.id;
  const moved = addInstance(target, nameWithoutNotes(item.name), {
    values: Object.fromEntries(
      carried.map(([key, instanceKey]) => [instanceKey, item.values[key]])
    ),
    units: Object.fromEntries(
      carried.flatMap(([key, instanceKey]) =>
        item.units[key] ? [[instanceKey, item.units[key]]] : []
      )
    ),
  });
  return moved.id;
}

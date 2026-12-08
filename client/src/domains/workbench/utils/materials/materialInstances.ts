import { withGreekLetters } from '@odysseus/shared-schemas';

import { createId } from '../ids/createId';

import {
  BIO_GROUP,
  INSTANCE_FIELDS,
  INTERNAL_ID_FIELD,
  SOURCE_ID_FIELD,
  fieldKey,
} from './materialCatalog';
import { findNamed, listedMaterials, nameWithoutNotes } from './materialLookup';

import type { FieldChoice } from './materialSectionFields';
import type {
  FieldDefinition,
  MaterialItem,
  MaterialInstance,
  MaterialInstances,
  Protocol,
} from '@odysseus/shared-schemas';

export const DONORS_LABEL = 'Donors';
const INSTANCE_LOT_FIELD = 'lot-vial';
const INSTANCE_KEY_OF_MATERIAL_KEY: Readonly<Record<string, string>> = {
  lot: INSTANCE_LOT_FIELD,
};

export const instanceIdsOf = (values: Readonly<Record<string, string>>): string[] =>
  [INTERNAL_ID_FIELD, SOURCE_ID_FIELD].flatMap(key => {
    const id = values[key]?.trim();
    return id ? [id] : [];
  });

function shownInstanceIdFact(values: Readonly<Record<string, string>>): string[] {
  const internalId = values[INTERNAL_ID_FIELD]?.trim();
  if (internalId) return [`ID ${internalId}`];
  const sourceId = values[SOURCE_ID_FIELD]?.trim();
  return sourceId ? [`Source ID ${sourceId}`] : [];
}

export function instanceListName(material: MaterialItem): string {
  const label = material.instances?.label.trim();
  return label ? label : DONORS_LABEL;
}

export const instanceTargetsOf = (
  protocol: Pick<Protocol, 'materials'>
): Array<{ value: string; label: string }> =>
  listedMaterials(protocol)
    .filter(item => item.group === BIO_GROUP)
    .map(item => ({ value: item.id, label: `${item.name} · ${instanceListName(item)}` }));

export const STARTING_INSTANCE_FIELDS: readonly string[] = INSTANCE_FIELDS.map(
  definition => definition.key
);

export const instanceFields = (instances: MaterialInstances): FieldDefinition[] => [
  ...INSTANCE_FIELDS,
  ...instances.customFields,
];

export const instanceColumns = (instances: MaterialInstances): FieldDefinition[] =>
  instances.shownFields.flatMap(key =>
    instanceFields(instances).filter(field => field.key === key)
  );

export function startInstances(
  item: MaterialItem,
  startingFields: readonly string[],
  learned: readonly FieldDefinition[]
): void {
  item.instances ??= {
    label: DONORS_LABEL,
    shownFields: [...startingFields],
    customFields: learned
      .filter(definition => startingFields.includes(definition.key))
      .map(definition => ({ ...definition })),
    rows: [],
  };
}

export function addInstance(
  instances: MaterialInstances,
  name: string,
  recalled?: Pick<MaterialInstance, 'values' | 'units'>
): MaterialInstance {
  const instance: MaterialInstance = {
    id: createId(),
    name: withGreekLetters(name.trim()),
    values: { ...recalled?.values },
    units: { ...recalled?.units },
  };
  instances.rows.push(instance);
  showFilledFields(instances, instance.values);
  return instance;
}

function showFilledFields(
  instances: MaterialInstances,
  values: Readonly<Record<string, string>>
): void {
  for (const [key, value] of Object.entries(values)) {
    if (value.trim() && instanceFields(instances).some(field => field.key === key)) {
      if (!instances.shownFields.includes(key)) instances.shownFields.push(key);
    }
  }
}

export function recallInstance(
  instances: MaterialInstances,
  remembered: Pick<MaterialInstance, 'name' | 'values' | 'units'>
): void {
  const listed = findNamed(instances.rows, remembered.name, row => row.name);
  if (!listed) {
    addInstance(instances, remembered.name, remembered);
    return;
  }
  const blanks = Object.entries(remembered.values).filter(([key]) => !listed.values[key]?.trim());
  for (const [key, value] of blanks) {
    listed.values[key] = value;
    if (remembered.units[key]) listed.units[key] = remembered.units[key];
  }
  showFilledFields(instances, Object.fromEntries(blanks));
}

export function addInstancesNamed(
  item: MaterialItem,
  names: readonly string[],
  startingFields: readonly string[],
  learned: readonly FieldDefinition[]
): void {
  startInstances(item, startingFields, learned);
  const { instances: instances } = item;
  if (!instances) return;
  for (const name of names) {
    if (name.trim() && !findNamed(instances.rows, name, row => row.name))
      addInstance(instances, name);
  }
}

export function instanceFieldChoices(
  instances: MaterialInstances,
  learned: readonly FieldDefinition[]
): FieldChoice[] {
  const own = instanceFields(instances);
  const remembered = learned.filter(definition => !own.some(field => field.key === definition.key));
  return [...own, ...remembered].map(definition => ({
    definition,
    isShown: instances.shownFields.includes(definition.key),
  }));
}

export function toggleInstanceField(
  instances: MaterialInstances,
  key: string,
  learned: readonly FieldDefinition[]
): void {
  if (instances.shownFields.includes(key)) {
    instances.shownFields = instances.shownFields.filter(shown => shown !== key);
    return;
  }
  const remembered = learned.find(definition => definition.key === key);
  const isOwn = instanceFields(instances).some(field => field.key === key);
  if (!isOwn && remembered) instances.customFields.push({ ...remembered });
  if (isOwn || remembered) instances.shownFields.push(key);
}

export function addCustomInstanceField(instances: MaterialInstances, label: string): void {
  const key = `custom-${fieldKey(label)}`;
  if (!instances.customFields.some(custom => custom.key === key)) {
    instances.customFields.push({
      key,
      label,
      kind: 'text',
      scope: 'material',
      unit: '',
      options: [],
    });
  }
  if (!instances.shownFields.includes(key)) instances.shownFields.push(key);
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

export function instancesIn(protocol: Pick<Protocol, 'materials'>): KnownInstanceMatch[] {
  return listedMaterials(protocol).flatMap(material =>
    (material.instances?.rows ?? []).map(instance => ({ material, instance }))
  );
}

export const findInstance = (
  matches: readonly KnownInstanceMatch[],
  name: string
): KnownInstanceMatch | undefined => findNamed(matches, name, match => match.instance.name);

function instanceSummary({ material, instance }: KnownInstanceMatch): string {
  const lot = instance.values[INSTANCE_LOT_FIELD]?.trim();
  const lotFact = lot ? [`Lot ${lot}`] : [];
  return [material.name.trim(), ...shownInstanceIdFact(instance.values), ...lotFact].join(' · ');
}

export interface InstanceSummary {
  name: string;
  summary: string;
}

export const instanceSummaries = (protocol: Pick<Protocol, 'materials'>): InstanceSummary[] =>
  instancesIn(protocol).map(match => ({
    name: match.instance.name,
    summary: instanceSummary(match),
  }));

export function moveIntoInstances(draft: Protocol, itemId: string, targetId: string): void {
  const target = listedMaterials(draft).find(candidate => candidate.id === targetId);
  const item = draft.materials.items.find(candidate => candidate.id === itemId);
  if (!target?.instances || !item || itemId === targetId) return;
  const instanceKeys = new Set(instanceFields(target.instances).map(field => field.key));
  const carried = Object.entries(item.values).flatMap(([key, value]) => {
    const instanceKey = INSTANCE_KEY_OF_MATERIAL_KEY[key] ?? key;
    return value.trim() && instanceKeys.has(instanceKey) ? [[key, instanceKey] as const] : [];
  });
  draft.materials.items = draft.materials.items.filter(candidate => candidate.id !== itemId);
  if (findNamed(target.instances.rows, item.name, row => row.name)) return;
  addInstance(target.instances, nameWithoutNotes(item.name), {
    values: Object.fromEntries(
      carried.map(([key, instanceKey]) => [instanceKey, item.values[key]])
    ),
    units: Object.fromEntries(
      carried.flatMap(([key, instanceKey]) =>
        item.units[key] ? [[instanceKey, item.units[key]]] : []
      )
    ),
  });
}

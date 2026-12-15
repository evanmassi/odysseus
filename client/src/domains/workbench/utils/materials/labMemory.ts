import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { instanceListOf } from './instanceLists';
import { LOT_FIELD, UNSORTED_GROUP, fieldScopes, isCustomFieldKey } from './materialCatalog';
import { type MaterialKnowledge, type RememberedMaterialType } from './materialGuesser';
import {
  INSTANCE_KEYS,
  hasInstanceKey,
  hasInstances,
  instanceFields,
  instanceKeyName,
  isSameInstance,
  rememberedInstancesOf,
} from './materialInstances';
import { kitMemoryKey, kitPartsOf } from './materialKits';
import { isKit, listedMaterials } from './materialLookup';

import type {
  FieldDefinition,
  LabMemory,
  MaterialInstance,
  MaterialItem,
  Protocol,
  ProtocolFluor,
  RememberedInstance,
} from '@odysseus/shared-schemas';

export const EMPTY_LAB_MEMORY: LabMemory = {
  knownTypes: {},
  materials: {},
  instances: {},
  fields: {},
  startingFields: {},
  fluors: {},
  instanceFields: {},
  startingInstanceFields: {},
  names: {},
  kitParts: {},
  controlNames: {},
};

type ListsByKey<Entry> = Record<string, Entry[]>;

function withListsLoaded<Entry>(
  here: ListsByKey<Entry>,
  loaded: ListsByKey<Entry>,
  withEntry: (list: Entry[], entry: Entry) => Entry[]
): ListsByKey<Entry> {
  const keys = new Set([...Object.keys(here), ...Object.keys(loaded)]);
  return Object.fromEntries(
    [...keys].map(key => [key, (loaded[key] ?? []).reduce(withEntry, here[key] ?? [])])
  );
}

const withField = (fields: FieldDefinition[], field: FieldDefinition): FieldDefinition[] => [
  ...fields.filter(({ key }) => key !== field.key),
  field,
];

export function withLoadedMemory(memory: LabMemory, loaded: LabMemory): LabMemory {
  return {
    knownTypes: { ...memory.knownTypes, ...loaded.knownTypes },
    materials: { ...memory.materials, ...loaded.materials },
    instances: withListsLoaded(memory.instances, loaded.instances, withRemembered),
    fields: withListsLoaded(memory.fields, loaded.fields, withField),
    startingFields: { ...memory.startingFields, ...loaded.startingFields },
    fluors: { ...memory.fluors, ...loaded.fluors },
    instanceFields: withListsLoaded(memory.instanceFields, loaded.instanceFields, withField),
    startingInstanceFields: { ...memory.startingInstanceFields, ...loaded.startingInstanceFields },
    names: { ...memory.names, ...loaded.names },
    kitParts: { ...memory.kitParts, ...loaded.kitParts },
    controlNames: { ...memory.controlNames, ...loaded.controlNames },
  };
}

export const materialKindKey = (item: Pick<MaterialItem, 'group' | 'type'>): string =>
  `${item.group}|${item.type}`;

interface ValuesAndUnits {
  values: Record<string, string>;
  units: Record<string, string>;
}

const valuesWhere = (from: ValuesAndUnits, isKept: (key: string) => boolean): ValuesAndUnits => ({
  values: Object.fromEntries(Object.entries(from.values).filter(([key]) => isKept(key))),
  units: Object.fromEntries(Object.entries(from.units).filter(([key]) => isKept(key))),
});

const keptOutsideRuns = (fields: readonly FieldDefinition[]) => {
  const scopes = new Map(fields.map(field => [field.key, field.scope]));
  return (key: string) => {
    const scope = scopes.get(key);
    return !isCustomFieldKey(key) && !!scope && scope !== 'run';
  };
};

function withRemembered<Entry extends ValuesAndUnits>(
  remembered: readonly Entry[],
  entry: Entry
): Entry[] {
  const isSame = (other: Entry) => isSameInstance(other.values, entry.values);
  const at = remembered.findIndex(isSame);
  if (at < 0) return [...remembered, entry];
  return [
    ...remembered.slice(0, at),
    entry,
    ...remembered.slice(at + 1).filter(other => !isSame(other)),
  ];
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const learnedFields = (
  memory: LabMemory,
  item: Pick<MaterialItem, 'group' | 'type'>
): readonly FieldDefinition[] => memory.fields[materialKindKey(item)] ?? [];

export const learnedInstanceFields = (
  memory: LabMemory,
  item: Pick<MaterialItem, 'group' | 'type'>
): readonly FieldDefinition[] => memory.instanceFields[materialKindKey(item)] ?? [];

export const startingInstanceFieldsOf = (
  memory: LabMemory,
  item: Pick<MaterialItem, 'group' | 'type' | 'values'>
): readonly string[] =>
  memory.startingInstanceFields[materialKindKey(item)] ?? instanceListOf(item).starting;

export type PinnedFields = 'startingFields' | 'startingInstanceFields';

export function toggleStartingField(
  memory: LabMemory,
  pins: PinnedFields,
  pinKey: string,
  key: string,
  current: readonly string[]
): LabMemory {
  const next = current.includes(key) ? current.filter(each => each !== key) : [...current, key];
  return { ...memory, [pins]: { ...memory[pins], [pinKey]: next } };
}

export function rememberName(memory: LabMemory, from: string, to: string): LabMemory {
  const key = normalizeMaterialKey(from);
  const name = to.trim();
  if (!key || !name || name === from.trim()) return memory;
  return { ...memory, names: { ...memory.names, [key]: name } };
}

export function rememberControlName(memory: LabMemory, name: string): LabMemory {
  const key = normalizeMaterialKey(name);
  const trimmed = name.trim();
  if (!key || memory.controlNames[key] === trimmed) return memory;
  return { ...memory, controlNames: { ...memory.controlNames, [key]: trimmed } };
}

export function rememberKind(
  memory: LabMemory,
  name: string,
  group: string,
  type: string
): LabMemory {
  if (!name.trim()) return memory;
  return {
    ...memory,
    knownTypes: { ...memory.knownTypes, [normalizeMaterialKey(name)]: { group, type } },
  };
}

export function learnFromMaterials(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  const listed = listedMaterials({ materials: { items } });
  return learnKitParts(learnInstances(learnMaterials(memory, listed), listed), listed);
}

function learnMaterials(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  const materials = { ...memory.materials };
  const instances = { ...memory.instances };
  const fields = { ...memory.fields };
  let hasLearned = false;
  for (const item of items) {
    if (item.group === UNSORTED_GROUP) continue;
    const key = normalizeMaterialKey(item.name);
    const scopeOf = fieldScopes(item);
    const learned = {
      group: item.group,
      type: item.type,
      ...valuesWhere(item, field => !isCustomFieldKey(field) && scopeOf(field) === 'material'),
      customFields: item.customFields
        .filter(({ key: field }) => !isCustomFieldKey(field))
        .map(definition => ({ ...definition })),
      shownFields: item.shownFields.filter(field => !isCustomFieldKey(field)),
    };
    if (!sameJson(materials[key], learned)) {
      materials[key] = learned;
      hasLearned = true;
    }
    const own = valuesWhere(item, field => scopeOf(field) === 'instance');
    const known = instances[key] ?? [];
    const next = hasInstanceKey(own.values)
      ? withRemembered(known, { name: instanceKeyName(own.values), ...own })
      : known;
    if (!sameJson(known, next)) {
      instances[key] = next;
      hasLearned = true;
    }
    const kind = materialKindKey(item);
    const knownFields = fields[kind] ?? [];
    const fresh = item.customFields.filter(
      definition =>
        item.shownFields.includes(definition.key) &&
        !knownFields.some(learnedField => learnedField.key === definition.key)
    );
    if (fresh.length) {
      fields[kind] = [...knownFields, ...fresh.map(definition => ({ ...definition }))];
      hasLearned = true;
    }
  }
  return hasLearned ? { ...memory, materials, instances, fields } : memory;
}

function learnInstances(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  const instances = { ...memory.instances };
  const listFields = { ...memory.instanceFields };
  let hasLearned = false;
  for (const item of items) {
    if (!hasInstances(item)) continue;
    const key = normalizeMaterialKey(item.name);
    const { isNamedByLot } = instanceListOf(item);
    const isKept = keptOutsideRuns(instanceFields(item));
    const known = instances[key] ?? [];
    let next = known;
    for (const row of item.instances.rows) {
      const name = row.name.trim();
      const kept = valuesWhere(row, isKept);
      const values = isNamedByLot ? { ...kept.values, [LOT_FIELD]: name } : kept.values;
      if (name && hasInstanceKey(values)) next = withRemembered(next, { ...kept, name, values });
    }
    if (!sameJson(known, next)) {
      instances[key] = next;
      hasLearned = true;
    }
    const kind = materialKindKey(item);
    const knownFields = listFields[kind] ?? [];
    const fresh = item.instances.customFields.filter(
      definition =>
        item.instances.shownFields.includes(definition.key) &&
        !knownFields.some(learnedField => learnedField.key === definition.key)
    );
    if (fresh.length) {
      listFields[kind] = [...knownFields, ...fresh.map(definition => ({ ...definition }))];
      hasLearned = true;
    }
  }
  return hasLearned ? { ...memory, instances, instanceFields: listFields } : memory;
}

function learnKitParts(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  const kitParts = { ...memory.kitParts };
  let hasLearned = false;
  for (const kit of items) {
    if (!isKit(kit)) continue;
    const names = kitPartsOf(items, kit.id).map(part => part.name.trim());
    const key = kitMemoryKey(kit);
    if (!names.length || JSON.stringify(kitParts[key]) === JSON.stringify(names)) continue;
    kitParts[key] = names;
    hasLearned = true;
  }
  return hasLearned ? { ...memory, kitParts } : memory;
}

const INSTANCE_OFFER_LIMIT = 6;

export function knownInstances(
  memory: LabMemory,
  item: Pick<MaterialItem, 'name'>,
  typed: string,
  listed: readonly MaterialInstance[]
): RememberedInstance[] {
  const query = normalizeMaterialKey(typed);
  if (!query) return [];
  const isListed = (entry: RememberedInstance) =>
    listed.some(
      row =>
        isSameInstance(row.values, entry.values) ||
        normalizeMaterialKey(row.name) === normalizeMaterialKey(entry.name)
    );
  const isTyped = (entry: RememberedInstance) =>
    [entry.name, ...INSTANCE_KEYS.map(key => entry.values[key] ?? '')].some(text =>
      normalizeMaterialKey(text).includes(query)
    );
  return rememberedInstancesOf(memory, item)
    .filter(entry => entry.name.trim() && !isListed(entry) && isTyped(entry))
    .slice(0, INSTANCE_OFFER_LIMIT);
}

export function rememberFluors(memory: LabMemory, fluors: readonly ProtocolFluor[]): LabMemory {
  const remembered = { ...memory.fluors };
  let hasLearned = false;
  for (const fluor of fluors) {
    const key = normalizeMaterialKey(fluor.name);
    if (JSON.stringify(remembered[key]) !== JSON.stringify(fluor)) {
      remembered[key] = fluor;
      hasLearned = true;
    }
  }
  return hasLearned ? { ...memory, fluors: remembered } : memory;
}

export function replaceFluor(
  memory: LabMemory,
  replacedName: string,
  fluor: ProtocolFluor
): LabMemory {
  const { [normalizeMaterialKey(replacedName)]: _replaced, ...fluors } = memory.fluors;
  return rememberFluors({ ...memory, fluors }, [fluor]);
}

export function materialKnowledge(
  memory: LabMemory,
  protocol: Pick<Protocol, 'fluors' | 'materials'>
): MaterialKnowledge {
  const fileFluorKeys = new Set(protocol.fluors.map(fluor => normalizeMaterialKey(fluor.name)));
  const rememberedFluors = Object.values(memory.fluors).filter(
    fluor => !fileFluorKeys.has(normalizeMaterialKey(fluor.name))
  );
  return {
    knownTypes: knownTypes(memory, protocol),
    fluors: [...protocol.fluors, ...rememberedFluors],
    yourNames: new Map(Object.entries(memory.names)),
  };
}

function knownTypes(
  memory: LabMemory,
  protocol: Pick<Protocol, 'materials'>
): Map<string, RememberedMaterialType> {
  const known = new Map<string, RememberedMaterialType>();
  for (const item of protocol.materials.items) {
    if (!item.name.trim() || item.group === UNSORTED_GROUP) continue;
    known.set(normalizeMaterialKey(item.name), {
      group: item.group,
      type: item.type,
      why: 'already in this protocol',
    });
  }
  for (const [key, kind] of Object.entries(memory.knownTypes)) known.set(key, kind);
  return known;
}

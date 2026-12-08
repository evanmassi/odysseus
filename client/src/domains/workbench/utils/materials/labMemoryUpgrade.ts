import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { instanceListOf } from './instanceLists';
import { BIO_GROUP, INTERNAL_ID_FIELD, SOURCE_ID_FIELD, fieldScopes } from './materialCatalog';
import { hasInstanceKey, instanceKeyName } from './materialInstances';
import { withDefaultStartingFields } from './materialItems';
import {
  keptOutsideRuns,
  materialKindKey,
  valuesWhere,
  withRemembered,
  type ValuesAndUnits,
} from './materialMemory';

import type {
  FieldDefinition,
  LabMemory,
  RememberedInstance,
  RememberedMaterial,
} from '@odysseus/shared-schemas';

const RANKED_FIELDS_VERSION = 2;
const SCOPED_MEMORY_VERSION = 4;
const INSTANCE_NAMES_VERSION = 5;
const INSTANCES_BY_MATERIAL_VERSION = 6;

const DONOR_LIST_OWNER = { group: BIO_GROUP, type: 'Primary cells', values: {} };

interface InstanceKnownById extends ValuesAndUnits {
  name: string;
  material: string;
}

type OldMemory = Omit<
  Partial<LabMemory>,
  'instances' | 'instanceFields' | 'startingInstanceFields'
> & {
  lots?: Record<string, ValuesAndUnits[]>;
  instances?: Record<string, InstanceKnownById>;
  instanceFields?: FieldDefinition[];
  startingInstanceFields?: Record<string, string[]>;
};

const SINGLE_DONOR_ID_FIELDS: readonly string[] = ['donor-id', 'donor-or-animal-id'];

const OLD_INSTANCE_KEYS: Readonly<Record<string, string>> = {
  donors: 'instances',
  donorFields: 'instanceFields',
  startingDonorFields: 'startingInstanceFields',
};

const mapRecord = <T>(record: Record<string, T> = {}, change: (value: T) => T) =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [key, change(value)]));

const withInternalId = (record: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      SINGLE_DONOR_ID_FIELDS.includes(key) ? INTERNAL_ID_FIELD : key,
      value,
    ])
  );

const withBothIds = (keys: readonly string[]) => [
  ...new Set(
    keys.flatMap(key =>
      SINGLE_DONOR_ID_FIELDS.includes(key) ? [INTERNAL_ID_FIELD, SOURCE_ID_FIELD] : [key]
    )
  ),
];

const withSplitDonorIds = (memory: OldMemory): OldMemory => ({
  ...memory,
  materials: mapRecord(memory.materials, material => ({
    ...material,
    values: withInternalId(material.values),
    units: withInternalId(material.units),
    shownFields: withBothIds(material.shownFields),
  })),
  startingFields: mapRecord(memory.startingFields, withBothIds),
  instances: mapRecord(memory.instances, instance => ({
    ...instance,
    values: withInternalId(instance.values),
    units: withInternalId(instance.units),
  })),
  startingInstanceFields: mapRecord(memory.startingInstanceFields, withBothIds),
});

const renameScope =
  (from: string, to: FieldDefinition['scope']) =>
  (definitions: readonly FieldDefinition[] = []): FieldDefinition[] =>
    definitions.map(definition =>
      (definition.scope as string) === from ? { ...definition, scope: to } : definition
    );

function withScopeRenamed(
  memory: OldMemory,
  from: string,
  to: FieldDefinition['scope']
): OldMemory {
  const renamed = renameScope(from, to);
  return {
    ...memory,
    fields: mapRecord(memory.fields, renamed),
    instanceFields: renamed(memory.instanceFields),
    materials: mapRecord(memory.materials, material => ({
      ...material,
      customFields: renamed(material.customFields),
    })),
  };
}

const withInstanceNames = (saved: Record<string, unknown>): OldMemory =>
  withScopeRenamed(
    Object.fromEntries(
      Object.entries(saved).map(([key, value]) => [OLD_INSTANCE_KEYS[key] ?? key, value])
    ) as OldMemory,
    'lot',
    'instance'
  );

function withValuesByScope(memory: OldMemory): OldMemory {
  const materials: Record<string, RememberedMaterial> = {};
  const lots: Record<string, ValuesAndUnits[]> = { ...memory.lots };
  for (const [name, material] of Object.entries(memory.materials ?? {})) {
    const scopeOf = fieldScopes(material);
    materials[name] = { ...material, ...valuesWhere(material, key => scopeOf(key) === 'material') };
    const lot = valuesWhere(material, key => scopeOf(key) === 'instance');
    if (hasInstanceKey(lot.values)) lots[name] = withRemembered(lots[name] ?? [], lot);
  }
  const isKept = keptOutsideRuns([
    ...instanceListOf(DONOR_LIST_OWNER).fields,
    ...(memory.instanceFields ?? []),
  ]);
  return {
    ...memory,
    materials,
    lots,
    instances: mapRecord(memory.instances, instance => ({
      ...instance,
      ...valuesWhere(instance, isKept),
    })),
  };
}

function withInstancesByMaterial({
  lots = {},
  instances = {},
  instanceFields = [],
  startingInstanceFields = {},
  ...memory
}: OldMemory): Partial<LabMemory> {
  const remembered: Record<string, RememberedInstance[]> = {};
  const remember = (material: string, entry: RememberedInstance) => {
    if (material) remembered[material] = withRemembered(remembered[material] ?? [], entry);
  };
  for (const [material, entries] of Object.entries(lots)) {
    for (const entry of entries)
      remember(material, { name: instanceKeyName(entry.values), ...entry });
  }
  for (const { name, material, values, units } of Object.values(instances)) {
    remember(normalizeMaterialKey(material), { name, values, units });
  }
  const donorListKind = materialKindKey(DONOR_LIST_OWNER);
  const donorPins = startingInstanceFields[BIO_GROUP];
  return {
    ...memory,
    instances: remembered,
    instanceFields: instanceFields.length ? { [donorListKind]: instanceFields } : {},
    startingInstanceFields: donorPins ? { [donorListKind]: donorPins } : {},
  };
}

export function upgradedLabMemory(
  saved: Record<string, unknown>,
  version: number
): Partial<LabMemory> {
  if (version >= INSTANCES_BY_MATERIAL_VERSION) return saved as Partial<LabMemory>;
  let memory = version < INSTANCE_NAMES_VERSION ? withInstanceNames(saved) : (saved as OldMemory);
  if (version < RANKED_FIELDS_VERSION && memory.startingFields) {
    memory = { ...memory, startingFields: withDefaultStartingFields(memory.startingFields) };
  }
  if (version < SCOPED_MEMORY_VERSION) {
    memory = withValuesByScope(withScopeRenamed(withSplitDonorIds(memory), 'protocol', 'material'));
  }
  return withInstancesByMaterial(memory);
}

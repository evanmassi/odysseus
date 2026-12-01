import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { DONOR_FIELDS, INTERNAL_ID_FIELD, SOURCE_ID_FIELD, fieldScopes } from './materialCatalog';
import { STARTING_DONOR_FIELDS, donorIdsOf } from './materialDonors';
import { type MaterialKnowledge, type RememberedMaterialType } from './materialGuesser';
import { UNSORTED_GROUP } from './materialItems';
import { isKit, kitMemoryKey, kitPartsOf } from './materialKits';
import { hasLotKey, isSameLot } from './materialLots';

import type {
  FieldDefinition,
  KnownDonor,
  LabMemory,
  MaterialItem,
  Protocol,
  ProtocolFluor,
  RememberedLot,
  RememberedMaterial,
} from '@odysseus/shared-schemas';

export const EMPTY_LAB_MEMORY: LabMemory = {
  knownTypes: {},
  materials: {},
  lots: {},
  fields: {},
  startingFields: {},
  fluors: {},
  donors: {},
  donorFields: [],
  startingDonorFields: {},
  names: {},
  kitParts: {},
};

export function withLoadedMemory(memory: LabMemory, loaded: LabMemory): LabMemory {
  return {
    knownTypes: { ...memory.knownTypes, ...loaded.knownTypes },
    materials: { ...memory.materials, ...loaded.materials },
    lots: { ...memory.lots, ...loaded.lots },
    fields: { ...memory.fields, ...loaded.fields },
    startingFields: { ...memory.startingFields, ...loaded.startingFields },
    fluors: { ...memory.fluors, ...loaded.fluors },
    donors: { ...memory.donors, ...loaded.donors },
    donorFields: [
      ...memory.donorFields.filter(
        field => !loaded.donorFields.some(({ key }) => key === field.key)
      ),
      ...loaded.donorFields,
    ],
    startingDonorFields: { ...memory.startingDonorFields, ...loaded.startingDonorFields },
    names: { ...memory.names, ...loaded.names },
    kitParts: { ...memory.kitParts, ...loaded.kitParts },
  };
}

const kindKey = (group: string, type: string) => `${group}|${type}`;

const SINGLE_DONOR_ID_FIELDS: readonly string[] = ['donor-id', 'donor-or-animal-id'];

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

export const withSplitDonorIds = (memory: Partial<LabMemory>): Partial<LabMemory> => ({
  ...memory,
  materials: mapRecord(memory.materials, material => ({
    ...material,
    values: withInternalId(material.values),
    units: withInternalId(material.units),
    shownFields: withBothIds(material.shownFields),
  })),
  startingFields: mapRecord(memory.startingFields, withBothIds),
  donors: mapRecord(memory.donors, donor => ({
    ...donor,
    values: withInternalId(donor.values),
    units: withInternalId(donor.units),
  })),
  startingDonorFields: mapRecord(memory.startingDonorFields, withBothIds),
});

const OLD_WHOLE_PROTOCOL_SCOPE = 'protocol';

const withMaterialScope = (definitions: readonly FieldDefinition[] = []): FieldDefinition[] =>
  definitions.map(definition =>
    (definition.scope as string) === OLD_WHOLE_PROTOCOL_SCOPE
      ? { ...definition, scope: 'material' }
      : definition
  );

export const withRenamedScopes = (memory: Partial<LabMemory>): Partial<LabMemory> => ({
  ...memory,
  fields: mapRecord(memory.fields, withMaterialScope),
  donorFields: withMaterialScope(memory.donorFields),
  materials: mapRecord(memory.materials, material => ({
    ...material,
    customFields: withMaterialScope(material.customFields),
  })),
});

interface ValuesAndUnits {
  values: Record<string, string>;
  units: Record<string, string>;
}

const valuesWhere = (from: ValuesAndUnits, isKept: (key: string) => boolean): ValuesAndUnits => ({
  values: Object.fromEntries(Object.entries(from.values).filter(([key]) => isKept(key))),
  units: Object.fromEntries(Object.entries(from.units).filter(([key]) => isKept(key))),
});

const keptForDonor = (custom: readonly FieldDefinition[]) => {
  const scopes = new Map([...DONOR_FIELDS, ...custom].map(field => [field.key, field.scope]));
  return (key: string) => {
    const scope = scopes.get(key);
    return !!scope && scope !== 'run';
  };
};

function withLot(lots: readonly RememberedLot[], lot: RememberedLot): RememberedLot[] {
  const others = lots.filter(other => !isSameLot(other.values, lot.values));
  const at = lots.findIndex(other => isSameLot(other.values, lot.values));
  if (at < 0) return [...lots, lot];
  return [...others.slice(0, at), lot, ...others.slice(at)];
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function withValuesByScope(memory: Partial<LabMemory>): Partial<LabMemory> {
  const materials: Record<string, RememberedMaterial> = {};
  const lots: Record<string, RememberedLot[]> = { ...memory.lots };
  for (const [name, material] of Object.entries(memory.materials ?? {})) {
    const scopeOf = fieldScopes(material);
    materials[name] = { ...material, ...valuesWhere(material, key => scopeOf(key) === 'material') };
    const lot = valuesWhere(material, key => scopeOf(key) === 'lot');
    if (hasLotKey(lot.values)) lots[name] = withLot(lots[name] ?? [], lot);
  }
  const isKept = keptForDonor(memory.donorFields ?? []);
  return {
    ...memory,
    materials,
    lots,
    donors: mapRecord(memory.donors, donor => ({ ...donor, ...valuesWhere(donor, isKept) })),
  };
}

export const learnedFields = (
  memory: LabMemory,
  item: Pick<MaterialItem, 'group' | 'type'>
): readonly FieldDefinition[] => memory.fields[kindKey(item.group, item.type)] ?? [];

export const startingDonorFieldsOf = (memory: LabMemory, group: string): readonly string[] =>
  memory.startingDonorFields[group] ?? STARTING_DONOR_FIELDS;

export type PinnedFields = 'startingFields' | 'startingDonorFields';

export function toggleStartingField(
  memory: LabMemory,
  pins: PinnedFields,
  group: string,
  key: string,
  current: readonly string[]
): LabMemory {
  const next = current.includes(key) ? current.filter(each => each !== key) : [...current, key];
  return { ...memory, [pins]: { ...memory[pins], [group]: next } };
}

export function rememberName(memory: LabMemory, from: string, to: string): LabMemory {
  const key = normalizeMaterialKey(from);
  const name = to.trim();
  if (!key || !name || name === from.trim()) return memory;
  return { ...memory, names: { ...memory.names, [key]: name } };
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

const donorKeysOf = (values: Readonly<Record<string, string>>): string[] =>
  donorIdsOf(values).map(normalizeMaterialKey);

function learnDonors(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  const knownDonors = { ...memory.donors };
  const donorFields = [...memory.donorFields];
  let hasLearned = false;
  for (const item of items) {
    if (!item.donors || item.isSetAside) continue;
    for (const row of item.donors.rows) {
      const ids = donorKeysOf(row.values);
      const [key] = ids;
      if (!key) continue;
      const learned = {
        name: row.name,
        material: item.name.trim(),
        ...valuesWhere(row, keptForDonor(item.donors.customFields)),
      };
      for (const [knownKey, knownDonor] of Object.entries(knownDonors)) {
        if (knownKey === key || !donorKeysOf(knownDonor.values).some(id => ids.includes(id))) {
          continue;
        }
        delete knownDonors[knownKey];
        hasLearned = true;
      }
      if (JSON.stringify(knownDonors[key]) !== JSON.stringify(learned)) {
        knownDonors[key] = learned;
        hasLearned = true;
      }
    }
    for (const definition of item.donors.customFields) {
      const isShown = item.donors.shownFields.includes(definition.key);
      if (isShown && !donorFields.some(known => known.key === definition.key)) {
        donorFields.push({ ...definition });
        hasLearned = true;
      }
    }
  }
  return hasLearned ? { ...memory, donors: knownDonors, donorFields: donorFields } : memory;
}

export function learnFromMaterials(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  return learnKitParts(learnDonors(learnMaterials(memory, items), items), items);
}

function learnMaterials(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  const materials = { ...memory.materials };
  const lots = { ...memory.lots };
  const fields = { ...memory.fields };
  let hasLearned = false;
  for (const item of items) {
    if (!item.name.trim() || item.isSetAside || item.group === UNSORTED_GROUP) continue;
    const key = normalizeMaterialKey(item.name);
    const scopeOf = fieldScopes(item);
    const learned = {
      group: item.group,
      type: item.type,
      ...valuesWhere(item, field => scopeOf(field) === 'material'),
      customFields: item.customFields.map(definition => ({ ...definition })),
      shownFields: [...item.shownFields],
    };
    if (!sameJson(materials[key], learned)) {
      materials[key] = learned;
      hasLearned = true;
    }
    const lot = valuesWhere(item, field => scopeOf(field) === 'lot');
    const knownLots = lots[key] ?? [];
    const nextLots = hasLotKey(lot.values) ? withLot(knownLots, lot) : knownLots;
    if (!sameJson(knownLots, nextLots)) {
      lots[key] = nextLots;
      hasLearned = true;
    }
    const kind = kindKey(item.group, item.type);
    const known = fields[kind] ?? [];
    const fresh = item.customFields.filter(
      definition =>
        item.shownFields.includes(definition.key) &&
        !known.some(learned => learned.key === definition.key)
    );
    if (fresh.length) {
      fields[kind] = [...known, ...fresh.map(definition => ({ ...definition }))];
      hasLearned = true;
    }
  }
  return hasLearned ? { ...memory, materials, lots, fields } : memory;
}

function learnKitParts(memory: LabMemory, items: readonly MaterialItem[]): LabMemory {
  const kitParts = { ...memory.kitParts };
  let hasLearned = false;
  for (const kit of items) {
    if (!isKit(kit) || kit.isSetAside || !kit.name.trim()) continue;
    const names = kitPartsOf(items, kit.id)
      .filter(part => !part.isSetAside && part.name.trim())
      .map(part => part.name.trim());
    const key = kitMemoryKey(kit);
    if (!names.length || JSON.stringify(kitParts[key]) === JSON.stringify(names)) continue;
    kitParts[key] = names;
    hasLearned = true;
  }
  return hasLearned ? { ...memory, kitParts } : memory;
}

const DONOR_OFFER_LIMIT = 6;

export function knownDonors(
  memory: LabMemory,
  typed: string,
  listed: readonly { values: Record<string, string> }[]
): KnownDonor[] {
  const query = normalizeMaterialKey(typed);
  if (!query) return [];
  const listedIds = new Set(listed.flatMap(row => donorKeysOf(row.values)));
  return Object.values(memory.donors)
    .filter(knownDonor => {
      const ids = donorKeysOf(knownDonor.values);
      return (
        !ids.some(id => listedIds.has(id)) &&
        [...ids, normalizeMaterialKey(knownDonor.name)].some(text => text.includes(query))
      );
    })
    .slice(0, DONOR_OFFER_LIMIT);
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
  for (const [key, material] of Object.entries(memory.materials)) {
    known.set(key, {
      group: material.group,
      type: material.type,
      why: 'from your earlier protocols',
    });
  }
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

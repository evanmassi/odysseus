import { lowerLead } from '../values/valueNames';

import {
  CELL_INSTANCE_FIELDS,
  CELL_TYPES,
  EQUIPMENT_GROUP,
  INTERNAL_ID_FIELD,
  LOT_FIELD,
  SOFTWARE_GROUP,
  SOURCE_ID_FIELD,
  SPECIES_FIELD,
  materialTypeOf,
} from './materialCatalog';

import type { FieldDefinition, MaterialItem } from '@odysseus/shared-schemas';

interface InstanceListKind {
  label: string;
  starting: readonly string[];
  isNamedByLot?: true;
  isThawedFromVials?: true;
}

const DONORS: InstanceListKind = {
  label: 'Donors',
  starting: [
    INTERNAL_ID_FIELD,
    SOURCE_ID_FIELD,
    'source',
    ...CELL_INSTANCE_FIELDS.map(field => field.key),
  ],
  isThawedFromVials: true,
};
const ANIMALS: InstanceListKind = {
  label: 'Animals',
  starting: ['animal-or-cohort-id', INTERNAL_ID_FIELD, SOURCE_ID_FIELD, 'collected'],
};
const CLONES: InstanceListKind = {
  label: 'Clones',
  starting: ['passage', 'authentication-date', 'mycoplasma-test-date'],
};
const STOCKS: InstanceListKind = { label: 'Stocks', starting: ['stock-id', 'od-at-use'] };
const BATCHES: InstanceListKind = {
  label: 'Batches',
  starting: ['titer-per-ml', 'source-line-or-donor', 'made-on', 'made-by'],
};
const SAMPLES: InstanceListKind = {
  label: 'Samples',
  starting: ['stock-concentration', 'a260-280', 'rin', 'made-on'],
};
const LOTS: InstanceListKind = {
  label: 'Lots',
  starting: ['stock-concentration', 'activity', 'expires'],
  isNamedByLot: true,
};

const KIND_OF_TYPE: Readonly<Record<string, InstanceListKind>> = {
  'Primary cells': DONORS,
  'Body fluid': DONORS,
  Organism: ANIMALS,
  'Cell line': CLONES,
  'Microbial strain': STOCKS,
  'Virus or vector': BATCHES,
  Plasmid: BATCHES,
  '3D culture': BATCHES,
  'Nucleic acid sample': SAMPLES,
  'Protein sample': SAMPLES,
};

const UNLISTED_GROUPS: ReadonlySet<string> = new Set([EQUIPMENT_GROUP, SOFTWARE_GROUP]);
const HUMAN_SPECIES = /\b(human|homo sapiens)\b/i;
const LEFT_OUT_OF_CELL_LISTS: ReadonlySet<string> = new Set([
  LOT_FIELD,
  'expires',
  'stock-concentration',
]);

type ListOwner = Pick<MaterialItem, 'group' | 'type' | 'values'>;

interface InstanceList {
  label: string;
  fields: readonly FieldDefinition[];
  starting: readonly string[];
  isNamedByLot: boolean;
  isThawedFromVials: boolean;
}

const SAME_IN_SINGULAR: ReadonlySet<string> = new Set(['series', 'species']);
const IRREGULAR_SINGULARS: Readonly<Record<string, string>> = { mice: 'mouse' };

export function oneOfList(label: string): string {
  const words = lowerLead(label.trim());
  const last = words.split(' ').at(-1)?.toLowerCase() ?? '';
  if (SAME_IN_SINGULAR.has(last)) return words;
  const irregular = IRREGULAR_SINGULARS[last];
  if (irregular) return `${words.slice(0, words.length - last.length)}${irregular}`;
  if (/ies$/i.test(words)) return words.replace(/ies$/i, 'y');
  if (/(ch|sh|x|ss|z|us)es$/i.test(words)) return words.replace(/es$/i, '');
  return /[^s]s$/i.test(words) ? words.slice(0, -1) : words;
}

export const canListInstances = (item: Pick<MaterialItem, 'group'>): boolean =>
  !UNLISTED_GROUPS.has(item.group);

function kindOf(item: ListOwner): InstanceListKind {
  if (item.type !== 'Tissue') return KIND_OF_TYPE[item.type] ?? LOTS;
  const species = item.values[SPECIES_FIELD]?.trim() ?? '';
  return !species || HUMAN_SPECIES.test(species) ? DONORS : ANIMALS;
}

export function instanceListOf(item: ListOwner): InstanceList {
  const kind = kindOf(item);
  const isCellType = CELL_TYPES.includes(item.type);
  const own = materialTypeOf(item.group, item.type).fields.filter(
    field =>
      (field.scope === 'instance' || kind.starting.includes(field.key)) &&
      !(isCellType && LEFT_OUT_OF_CELL_LISTS.has(field.key)) &&
      !(kind.isNamedByLot && field.key === LOT_FIELD)
  );
  const ownKeys = new Set(own.map(field => field.key));
  const fields = isCellType
    ? [...own, ...CELL_INSTANCE_FIELDS.filter(field => !ownKeys.has(field.key))]
    : own;
  const keys = new Set(fields.map(field => field.key));
  return {
    label: kind.label,
    fields,
    starting: kind.starting.filter(key => keys.has(key)),
    isNamedByLot: !!kind.isNamedByLot,
    isThawedFromVials: !!kind.isThawedFromVials,
  };
}

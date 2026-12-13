import { withGreekLetters, normalizeMaterialKey } from '@odysseus/shared-schemas';

import { firstCardOrNew } from '../cards/createCard';
import { keepFluorsUsedBy } from '../fluors/fileFluors';
import { displayValue } from '../formulas/quantities';
import { createId } from '../ids/createId';

import {
  UNIT_PER_ITEM,
  columnRank,
  fieldUnit,
  isPlaceholder,
  materialFieldByKey,
  materialFields,
  materialGroup,
  materialTypeOf,
  fieldScopes,
  offeredMaterialFields,
} from './materialCatalog';
import {
  guessMaterial,
  type MaterialAmount,
  type MaterialGuess,
  type MaterialKnowledge,
} from './materialGuesser';
import { isSameInstance, rememberedInstanceWith, rememberedInstancesOf } from './materialInstances';
import { findMaterial, materialNamed, setAsideIdsOf, unfoldGroup } from './materialLookup';

import type {
  LabMemory,
  RememberedMaterial,
  FieldDefinition,
  MaterialItem,
  Protocol,
} from '@odysseus/shared-schemas';

export const OTHER_TYPE = 'Other';

const AMOUNT_FIELDS = [
  'amount',
  'dilution',
  'final-concentration',
  'stock-concentration',
  'top-concentration',
  'coating-concentration',
];
const MOLAR_STOCK_UNITS = new Set(['mM', 'M']);

const hasText = (value: string | undefined): value is string => !!value?.trim();

const materialDefaultFields = (group: string, type: string): readonly string[] =>
  materialTypeOf(group, type).starting;

const groupDefaultFields = (group: string): string[] => [
  ...new Set(
    Object.keys(materialGroup(group).types).flatMap(type => materialDefaultFields(group, type))
  ),
];

export const groupStartingFields = (memory: LabMemory, group: string): readonly string[] =>
  memory.startingFields[group] ?? groupDefaultFields(group);

export const withDefaultStartingFields = (
  startingFields: Readonly<Record<string, readonly string[]>>
): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(startingFields).map(([group, pinned]) => [
      group,
      [...new Set([...pinned, ...groupDefaultFields(group)])],
    ])
  );

const learnedFieldInGroup = (memory: LabMemory, group: string, key: string) =>
  Object.entries(memory.fields)
    .filter(([kind]) => kind.startsWith(`${group}|`))
    .flatMap(([, definitions]) => definitions)
    .find(definition => definition.key === key);

function addStartingFields(item: MaterialItem, memory: LabMemory): readonly string[] {
  const pinned = memory.startingFields[item.group];
  if (!pinned) return materialDefaultFields(item.group, item.type);
  for (const key of pinned) {
    if (materialFields(item).some(definition => definition.key === key)) continue;
    const learned = learnedFieldInGroup(memory, item.group, key);
    if (learned) item.customFields.push({ ...learned });
  }
  return pinned;
}

export function showMaterialField(item: MaterialItem, key: string): void {
  if (!item.shownFields.includes(key)) item.shownFields.push(key);
}

function newMaterial(group: string, type: string, name: string, memory: LabMemory): MaterialItem {
  const item: MaterialItem = {
    id: createId(),
    group,
    type,
    name: withGreekLetters(name),
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  };
  const starting = addStartingFields(item, memory);
  const keys = new Set(materialFields(item).map(definition => definition.key));
  item.shownFields = starting.filter(key => keys.has(key));
  return item;
}

export function applyMaterialType(
  item: MaterialItem,
  group: string,
  type: string,
  memory: LabMemory
): void {
  item.group = group;
  item.type = type;
  const starting = addStartingFields(item, memory);
  const keys = new Set(offeredMaterialFields(item).map(definition => definition.key));
  item.shownFields = [...new Set([...item.shownFields, ...starting])].filter(key => keys.has(key));
}

export function materialText(item: MaterialItem, definition: FieldDefinition): string {
  const raw = item.values[definition.key] ?? '';
  if (!raw.trim()) return '';
  if (definition.kind !== 'number') return raw.trim();
  const unit = fieldUnit(item, definition);
  const unitName = definition.nameByUnit?.[unit];
  const isOwnWord = !!unitName && unitName.toLowerCase() !== definition.label.toLowerCase();
  return `${displayValue(raw, unit)}${isOwnWord ? ` ${unitName}` : ''}`;
}

export function writeMaterialField(
  item: MaterialItem,
  definition: FieldDefinition,
  value: string
): void {
  const isOwn = materialFields(item).some(own => own.key === definition.key);
  if (!isOwn && value.trim()) item.customFields.push({ ...definition });
  item.values[definition.key] = value;
  if (value.trim()) showMaterialField(item, definition.key);
}

export function copyMaterialField(item: MaterialItem, source: MaterialItem, key: string): boolean {
  const own = materialFields(item).find(definition => definition.key === key);
  const definition = own ?? materialFields(source).find(candidate => candidate.key === key);
  if (!definition) return false;
  if (!own) item.customFields.push({ ...definition });
  item.values[key] = source.values[key] ?? '';
  if (source.units[key]) item.units[key] = source.units[key];
  showMaterialField(item, key);
  return true;
}

export function mergeMaterialInto(target: MaterialItem, source: MaterialItem): void {
  const targetKeys = new Set(materialFields(target).map(definition => definition.key));
  for (const definition of materialFields(source)) {
    const { key } = definition;
    if (!hasText(source.values[key]) || hasText(target.values[key])) continue;
    if (!targetKeys.has(key)) target.customFields.push({ ...definition });
    target.values[key] = source.values[key];
    if (source.units[key]) target.units[key] = source.units[key];
    showMaterialField(target, key);
  }
}

const PRODUCT_FIELDS = ['source', 'catalog', 'rrid', 'clone'];

const isSameProduct = (values: Record<string, string>, others: Record<string, string>) =>
  PRODUCT_FIELDS.every(key => {
    const [mine, theirs] = [values[key] ?? '', others[key] ?? ''].map(value =>
      isPlaceholder(value) ? '' : normalizeMaterialKey(value)
    );
    return !mine || !theirs || mine === theirs;
  });

export const findAlreadyListed = (
  items: readonly MaterialItem[],
  item: MaterialItem,
  keptBoth: readonly string[]
): MaterialItem | undefined => {
  const key = normalizeMaterialKey(item.name);
  const setAsideIds = setAsideIdsOf(items);
  const matches = items.filter(
    other =>
      other.id !== item.id &&
      normalizeMaterialKey(other.name) === key &&
      isSameProduct(item.values, other.values)
  );
  const listed = matches.find(other => !setAsideIds.has(other.id));
  return listed && !keptBoth.includes(key)
    ? listed
    : matches.find(other => setAsideIds.has(other.id));
};

export function restoreMaterial(
  draft: Pick<Protocol, 'cards' | 'materials'>,
  itemId: string
): void {
  const { items } = draft.materials;
  const item = items.find(candidate => candidate.id === itemId);
  if (!item) return;
  const kit = items.find(candidate => candidate.id === item.kitId);
  item.isSetAside = false;
  if (kit) kit.isSetAside = false;
  unfoldGroup(draft, (kit ?? item).group);
}

export function restoreNamed(
  draft: Pick<Protocol, 'cards' | 'materials'>,
  candidates: readonly MaterialItem[],
  name: string,
  typed: MaterialItem
): MaterialItem | undefined {
  const setAsideIds = setAsideIdsOf(draft.materials.items);
  const setAside = candidates.filter(item => setAsideIds.has(item.id));
  const item = findMaterial(setAside, name) ?? findMaterial(setAside, typed.name);
  if (!item) return undefined;
  restoreMaterial(draft, item.id);
  mergeMaterialInto(item, typed);
  return item;
}

export function ensureMaterial(
  draft: Protocol,
  name: string,
  createMaterial: (name: string) => MaterialItem,
  pageId: string
): MaterialItem {
  const listed = materialNamed(draft, name);
  if (listed) return listed;
  const created = createMaterial(name);
  const sameNamed = materialNamed(draft, created.name);
  if (sameNamed) {
    mergeMaterialInto(sameNamed, created);
    return sameNamed;
  }
  const restored = restoreNamed(draft, draft.materials.items, name, created);
  if (!restored) {
    draft.materials.items.push(created);
    unfoldGroup(draft, created.group);
  }
  firstCardOrNew(draft, 'materials', pageId);
  return restored ?? created;
}

function placeAmount(item: MaterialItem, { value, unit }: MaterialAmount): void {
  const fields = materialFields(item);
  const order = MOLAR_STOCK_UNITS.has(unit)
    ? ['stock-concentration', ...AMOUNT_FIELDS]
    : AMOUNT_FIELDS;
  for (const key of order) {
    const definition = fields.find(candidate => candidate.key === key);
    if (!definition) continue;
    if (definition.kind === 'text') {
      item.values[key] =
        unit === '1:N' ? `1:${value}` : `${value}${unit === '%' ? '' : ' '}${unit}`;
    } else if (definition.unit === UNIT_PER_ITEM && (definition.units?.includes(unit) ?? true)) {
      item.values[key] = value;
      item.units[key] = unit;
    } else if (definition.unit === unit) {
      item.values[key] = value;
    } else {
      continue;
    }
    showMaterialField(item, key);
    return;
  }
}

function recallMaterial(item: MaterialItem, recalled: RememberedMaterial | undefined): void {
  if (!recalled || recalled.group !== item.group || recalled.type !== item.type) return;
  if (!isSameProduct(item.values, recalled.values)) return;
  for (const custom of recalled.customFields) {
    if (!materialFields(item).some(definition => definition.key === custom.key)) {
      item.customFields.push({ ...custom });
    }
  }
  for (const [key, value] of Object.entries(recalled.values)) {
    if (hasText(item.values[key]) || !value.trim() || isPlaceholder(value)) continue;
    item.values[key] = value;
    if (recalled.units[key]) item.units[key] = recalled.units[key];
  }
  item.shownFields = [...new Set([...item.shownFields, ...recalled.shownFields])];
}

function fillFromRememberedInstance(item: MaterialItem, memory: LabMemory): void {
  const remembered = rememberedInstancesOf(memory, item).find(entry =>
    isSameInstance(item.values, entry.values)
  );
  if (!remembered) return;
  for (const [key, value] of Object.entries(remembered.values)) {
    if (hasText(item.values[key]) || isPlaceholder(value)) continue;
    item.values[key] = value;
    if (remembered.units[key]) item.units[key] = remembered.units[key];
    showMaterialField(item, key);
  }
}

export function switchLot(
  item: MaterialItem,
  memory: LabMemory,
  key: string,
  previous: string
): void {
  const value = item.values[key] ?? '';
  if (normalizeMaterialKey(previous) === normalizeMaterialKey(value)) return;
  const remembered = rememberedInstancesOf(memory, item);
  const isRemembered = (text: string) => !!rememberedInstanceWith(remembered, key, text);
  if (!isRemembered(value) && !isRemembered(previous)) return;
  const scopeOf = fieldScopes(item);
  for (const field of Object.keys(item.values)) {
    if (field === key || scopeOf(field) !== 'instance') continue;
    delete item.values[field];
    delete item.units[field];
  }
  fillFromRememberedInstance(item, memory);
}

const TYPED_DETAIL_FIELDS = ['rrid', 'cas-number', 'catalog', 'conjugate'];

function keepTypedDetails(item: MaterialItem, values: Readonly<Record<string, string>>): void {
  for (const key of TYPED_DETAIL_FIELDS) {
    const definition = materialFieldByKey(key);
    const value = values[key];
    if (!definition || !value || materialFields(item).some(own => own.key === key)) continue;
    writeMaterialField(item, definition, value);
  }
}

function writeGuessedValues(item: MaterialItem, values: Readonly<Record<string, string>>): void {
  const fields = materialFields(item);
  for (const [key, value] of Object.entries(values)) {
    const definition = fields.find(candidate => candidate.key === key);
    if (!definition || (definition.kind === 'choice' && !definition.options.includes(value))) {
      continue;
    }
    if (hasText(item.values[key])) continue;
    item.values[key] = value;
    showMaterialField(item, key);
  }
}

export function materialFromGuess(guess: MaterialGuess, memory: LabMemory): MaterialItem {
  const item = newMaterial(guess.group, guess.type, guess.name, memory);
  writeGuessedValues(item, guess.values);
  keepTypedDetails(item, guess.values);
  if (guess.amount) placeAmount(item, guess.amount);
  recallMaterial(item, memory.materials[normalizeMaterialKey(item.name)]);
  fillFromRememberedInstance(item, memory);
  writeGuessedValues(item, guess.listFacts ?? {});
  return item;
}

export const materialFromName = (
  name: string,
  known: MaterialKnowledge,
  memory: LabMemory
): MaterialItem => materialFromGuess(guessMaterial(name, known), memory);

export const materialCreator =
  (draft: Protocol, known: MaterialKnowledge, memory: LabMemory) =>
  (name: string): MaterialItem => {
    const item = materialFromName(name, known, memory);
    keepFluorsUsedBy(draft, [item], known.fluors);
    return item;
  };

export function materialColumns(items: readonly MaterialItem[]): FieldDefinition[] {
  const columns: FieldDefinition[] = [];
  for (const item of items) {
    for (const definition of materialFields(item)) {
      const isShown = item.shownFields.includes(definition.key);
      if (isShown && !columns.some(column => column.key === definition.key)) {
        columns.push(definition);
      }
    }
  }
  const rank = columnRank(items);
  return columns.sort((x, y) => rank(x.key) - rank(y.key));
}

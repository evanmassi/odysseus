import { firstCardOrNew } from '../cards/createCard';
import { nameWithin } from '../formulas/formulaScopes';
import { createId } from '../ids/createId';
import { fieldLabel, fieldName, materialFields } from '../materials/materialCatalog';
import { showMaterialField, writeMaterialField } from '../materials/materialItems';
import { hideSectionField } from '../materials/materialSectionFields';

import { parseValueLine, settledLine, type ParsedValueLine } from './valueLines';
import { amountFor, fieldPlace } from './valueUnits';

import type { RoutedValue } from './valueRouting';
import type { ValueSuggestion } from './valueSuggestions';
import type {
  FieldDefinition,
  MaterialItem,
  Protocol,
  ProtocolValues,
  ValueItem,
  ValueRow,
} from '@odysseus/shared-schemas';

export interface LinkedValue {
  material: MaterialItem;
  field: FieldDefinition;
  value: string;
  unit: string;
  label: string;
  name: string;
  units: readonly string[];
}

export const materialValueOf = (material: MaterialItem, field: FieldDefinition): LinkedValue => ({
  material,
  field,
  value: material.values[field.key] ?? '',
  label: fieldLabel(material, field),
  name: fieldName(material, field),
  ...fieldPlace(material, field),
});

export const materialsById = (protocol: Pick<Protocol, 'materials'>): Map<string, MaterialItem> =>
  new Map(protocol.materials.items.map(item => [item.id, item]));

export function linkedValueOf(
  values: ProtocolValues,
  item: ValueItem,
  materials: ReadonlyMap<string, MaterialItem>
): LinkedValue | undefined {
  if (!('materialField' in item)) return undefined;
  const valueRow = values.rows.find(candidate => candidate.id === item.row);
  const material =
    valueRow && 'materialId' in valueRow ? materials.get(valueRow.materialId) : undefined;
  const field =
    material && materialFields(material).find(definition => definition.key === item.materialField);
  return material && field && materialValueOf(material, field);
}

export const valuesInRow = (values: ProtocolValues, valueRowId: string): ValueItem[] =>
  values.items.filter(item => (item.row ?? '') === valueRowId);

export function valueRowName(
  valueRow: ValueRow,
  materials: ReadonlyMap<string, MaterialItem>
): string {
  if ('mixName' in valueRow) return valueRow.mixName.trim();
  return materials.get(valueRow.materialId)?.name.trim() ?? valueRow.materialName ?? '';
}

function editTarget(draft: Protocol, itemId: string) {
  const item = draft.values.items.find(candidate => candidate.id === itemId);
  if (!item) return undefined;
  return { item, linked: linkedValueOf(draft.values, item, materialsById(draft)) };
}

export function insertAfterPeers(values: ProtocolValues, valueRowId: string, added: ValueItem[]) {
  const last = valuesInRow(values, valueRowId).at(-1);
  values.items.splice(last ? values.items.indexOf(last) + 1 : values.items.length, 0, ...added);
}

export function renameValue(draft: Protocol, itemId: string, name: string): void {
  const target = editTarget(draft, itemId);
  if (!target) return;
  if (target.linked) {
    const { material, field } = target.linked;
    const column = draft.materials.items.filter(
      peer =>
        peer.group === material.group && materialFields(peer).some(each => each.key === field.key)
    );
    for (const peer of column) {
      if (name.trim()) peer.fieldLabels[field.key] = name;
      else delete peer.fieldLabels[field.key];
    }
  } else if (!('materialField' in target.item)) target.item.name = name;
}

export function setValueAmount(draft: Protocol, itemId: string, value: string): void {
  const target = editTarget(draft, itemId);
  if (!target) return;
  if (target.linked) target.linked.material.values[target.linked.field.key] = value;
  else if (!('materialField' in target.item)) target.item.value = value;
}

export function setValueUnit(draft: Protocol, itemId: string, unit: string): void {
  const target = editTarget(draft, itemId);
  if (!target) return;
  if (target.linked) target.linked.material.units[target.linked.field.key] = unit;
  else if (!('materialField' in target.item)) target.item.unit = unit;
}

export function addValueLines(
  draft: Protocol,
  lines: readonly string[],
  valueRowId: string
): string | undefined {
  const added = lines.flatMap(line => {
    const parsed = parseValueLine(line);
    return parsed
      ? [{ id: createId(), ...settledLine(parsed), ...(valueRowId && { row: valueRowId }) }]
      : [];
  });
  insertAfterPeers(draft.values, valueRowId, added);
  return added.length === 1 && !added[0].value ? added[0].id : undefined;
}

export function addSuggestedValue(
  draft: Protocol,
  valueRowId: string,
  suggestion: ValueSuggestion
): string {
  if (suggestion.kind === 'value') {
    const id = createId();
    const { name, value, unit } = suggestion;
    insertAfterPeers(draft.values, valueRowId, [{ id, row: valueRowId, name, value, unit }]);
    return id;
  }
  const { materialField } = suggestion;
  const valueRow = draft.values.rows.find(candidate => candidate.id === valueRowId);
  const material =
    valueRow && 'materialId' in valueRow
      ? materialsById(draft).get(valueRow.materialId)
      : undefined;
  if (material) showMaterialField(material, materialField);
  const linked = draft.values.items.find(
    item =>
      'materialField' in item && item.row === valueRowId && item.materialField === materialField
  );
  if (linked) return linked.id;
  const id = createId();
  insertAfterPeers(draft.values, valueRowId, [{ id, row: valueRowId, materialField }]);
  return id;
}

export function addValueRow(draft: Protocol, materialId: string | undefined): string {
  const id = createId();
  draft.values.rows.push(materialId ? { id, materialId } : { id, mixName: '' });
  return id;
}

export function materialRowId(draft: Protocol, materialId: string): string {
  const existing = draft.values.rows.find(
    valueRow => 'materialId' in valueRow && valueRow.materialId === materialId
  );
  return existing?.id ?? addValueRow(draft, materialId);
}

export function addNamedValue(
  draft: Protocol,
  line: ParsedValueLine,
  material: MaterialItem | undefined,
  pageId: string
): void {
  firstCardOrNew(draft, 'values', pageId);
  const valueRowId = material ? materialRowId(draft, material.id) : '';
  insertAfterPeers(draft.values, valueRowId, [
    {
      id: createId(),
      ...line,
      name: nameWithin(line.name, material),
      ...(valueRowId && { row: valueRowId }),
    },
  ]);
}

export function addRoutedValue(draft: Protocol, { line, destination }: RoutedValue) {
  if (destination.kind === 'general') {
    const id = createId();
    insertAfterPeers(draft.values, '', [{ id, ...line }]);
    return id;
  }
  const { materialId } = destination;
  const mixRowId = destination.kind === 'row' ? destination.valueRowId : undefined;
  const valueRowId = materialId ? materialRowId(draft, materialId) : mixRowId;
  if (!valueRowId) return undefined;
  if (destination.kind === 'row') {
    const { label } = destination;
    return addSuggestedValue(draft, valueRowId, {
      kind: 'value',
      name: label,
      value: line.value,
      unit: line.unit,
      label,
    });
  }
  const material = materialsById(draft).get(destination.materialId);
  if (!material) return undefined;
  const { field } = destination;
  const amount = line.value
    ? amountFor(fieldPlace(material, field), line.value, line.unit)
    : undefined;
  if (amount) {
    writeMaterialField(material, field, amount.value);
    if (amount.unit) material.units[field.key] = amount.unit;
  }
  return addSuggestedValue(draft, valueRowId, {
    kind: 'field',
    materialField: field.key,
    label: field.label,
  });
}

export type ValueRowTarget =
  | { kind: 'material'; materialId: string }
  | { kind: 'row'; valueRowId: string };

export function moveValueToRow(draft: Protocol, itemId: string, target: ValueRowTarget): void {
  const item = draft.values.items.find(candidate => candidate.id === itemId);
  if (!item || 'materialField' in item) return;
  const valueRowId =
    target.kind === 'material' ? materialRowId(draft, target.materialId) : target.valueRowId;
  if (!valueRowId) return;
  const moved = { ...item, row: valueRowId };
  draft.values.items.splice(draft.values.items.indexOf(item), 1);
  insertAfterPeers(draft.values, valueRowId, [moved]);
}

export function renameValueRow(draft: Protocol, valueRowId: string, name: string): void {
  const valueRow = draft.values.rows.find(candidate => candidate.id === valueRowId);
  if (!valueRow) return;
  if ('mixName' in valueRow) {
    valueRow.mixName = name;
    return;
  }
  const material = materialsById(draft).get(valueRow.materialId);
  if (material) material.name = name;
}

export function removeValue(draft: Protocol, itemId: string): void {
  draft.values.items = draft.values.items.filter(candidate => candidate.id !== itemId);
}

export function removeMaterialValue(
  draft: Protocol,
  materialId: string,
  field: FieldDefinition
): void {
  const { values } = draft;
  const materials = materialsById(draft);
  const material = materials.get(materialId);
  if (!material) return;
  values.items = values.items.filter(item => {
    const linked = linkedValueOf(values, item, materials);
    return linked?.material !== material || linked.field.key !== field.key;
  });
  hideSectionField([material], field.key);
}

export function removeValueRow(draft: Protocol, valueRowId: string): void {
  const { values } = draft;
  values.rows = values.rows.filter(candidate => candidate.id !== valueRowId);
  values.items = values.items.filter(item => item.row !== valueRowId);
}

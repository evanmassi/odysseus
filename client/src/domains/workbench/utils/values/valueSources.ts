import { prepRoundToId } from '../dilutions/dilutionCalculations';
import { dilutionRuns } from '../dilutions/dilutionRuns';
import { SERIES_FIELDS, seriesNumberId, type SeriesField } from '../dilutions/seriesNumbers';
import { readReference } from '../formulas/nameReferences';
import {
  CELL_COUNT_FIELDS,
  INSTANCE_VALUE_FIELDS,
  materialFields,
  materialValueId,
  type CellCount,
} from '../materials/materialCatalog';
import { writeInstanceField } from '../materials/materialInstances';
import { writeMaterialField } from '../materials/materialItems';
import { materialsById } from '../materials/materialLookup';
import { editRecipeEntry } from '../materials/materialRecipe';
import { recipeAmountId } from '../materials/materialRecipeCalculations';
import { setPrepSetting, setSeriesNumber, setSeriesTopUnit } from '../plateMap/seriesEdits';

import {
  plateValueRows,
  setPlateRowUnit,
  setPlateRowValue,
  type PlateValueRow,
} from './plateValueRows';
import { setValueAmount, setValueUnit } from './valueEdits';
import { fieldPlace } from './valueUnits';

import type { CountSubject } from '../materials/cellCounts';
import type { StepSeries } from '../plateMap/plateSeries';
import type { FieldDefinition, Protocol } from '@odysseus/shared-schemas';

type SavedNumbers = Pick<Protocol, 'materials' | 'values' | 'plateMaps' | 'series'>;

export type ValueSource =
  | { kind: 'item'; itemId: string }
  | { kind: 'material'; materialId: string; field: FieldDefinition }
  | { kind: 'instance'; materialId: string; instanceId: string; field: FieldDefinition }
  | { kind: 'plate'; row: PlateValueRow }
  | { kind: 'recipe'; materialId: string; entryId: string }
  | { kind: 'roundTo'; seriesIds: string[] }
  | { kind: 'series'; seriesIds: string[]; field: SeriesField };

const COUNT_FIELDS: readonly FieldDefinition[] = Object.values(CELL_COUNT_FIELDS);
const INSTANCE_FIELDS: readonly FieldDefinition[] = [...COUNT_FIELDS, ...INSTANCE_VALUE_FIELDS];

export const isCellCountSource = (source: ValueSource): boolean =>
  (source.kind === 'material' || source.kind === 'instance') &&
  COUNT_FIELDS.some(field => field.key === source.field.key);

export function countSource(
  { material, instance }: Pick<CountSubject, 'material' | 'instance'>,
  count: CellCount
): ValueSource {
  const field = CELL_COUNT_FIELDS[count];
  return instance
    ? { kind: 'instance', materialId: material.id, instanceId: instance.id, field }
    : { kind: 'material', materialId: material.id, field };
}

function materialSourceOf(protocol: SavedNumbers, id: string): ValueSource | undefined {
  for (const material of protocol.materials.items) {
    const fields = [...materialFields(material), ...COUNT_FIELDS];
    const field = fields.find(definition => materialValueId(material.id, definition.key) === id);
    if (field) return { kind: 'material', materialId: material.id, field };
    const entry = material.recipe.find(
      candidate => recipeAmountId(material.id, candidate.id) === id
    );
    if (entry) return { kind: 'recipe', materialId: material.id, entryId: entry.id };
    for (const instance of material.instances?.rows ?? []) {
      const instanceField = INSTANCE_FIELDS.find(
        definition => materialValueId(instance.id, definition.key) === id
      );
      if (instanceField) {
        return {
          kind: 'instance',
          materialId: material.id,
          instanceId: instance.id,
          field: instanceField,
        };
      }
    }
  }
  return undefined;
}

export function valueSourceOf(protocol: SavedNumbers, id: string): ValueSource | undefined {
  if (protocol.values.items.some(item => item.id === id && 'name' in item)) {
    return { kind: 'item', itemId: id };
  }
  const material = materialSourceOf(protocol, id);
  if (material) return material;
  for (const plateMap of protocol.plateMaps) {
    const row = plateValueRows(plateMap).find(candidate => candidate.id === id);
    if (row) return { kind: 'plate', row };
  }
  const runs = dilutionRuns(protocol);
  const run = runs.find(candidate => prepRoundToId(candidate) === id);
  if (run) return { kind: 'roundTo', seriesIds: run.seriesIds };
  for (const candidate of runs) {
    const field = SERIES_FIELDS.find(each => seriesNumberId(candidate, each) === id);
    if (field) return { kind: 'series', seriesIds: candidate.seriesIds, field };
  }
  return undefined;
}

export function writeValueSource(draft: Protocol, source: ValueSource, value: string): void {
  switch (source.kind) {
    case 'item':
      setValueAmount(draft, source.itemId, value);
      return;
    case 'plate':
      setPlateRowValue(draft, source.row, value);
      return;
    case 'recipe':
      editRecipeEntry(draft, source.materialId, source.entryId, { amount: value });
      return;
    case 'roundTo':
      for (const seriesId of source.seriesIds) setPrepSetting(draft, seriesId, 'roundTo', value);
      return;
    case 'series':
      for (const seriesId of source.seriesIds)
        setSeriesNumber(draft, seriesId, source.field, value);
      return;
  }
  const material = materialsById(draft.materials.items).get(source.materialId);
  if (!material) return;
  if (source.kind === 'material') {
    writeMaterialField(material, source.field, value);
    return;
  }
  const instance = material.instances?.rows.find(row => row.id === source.instanceId);
  if (material.instances && instance)
    writeInstanceField(material.instances, instance, source.field.key, value);
}

type OwnedSource = Extract<ValueSource, { kind: 'material' | 'instance' }>;

function sourceOwner(protocol: Pick<Protocol, 'materials'>, source: OwnedSource) {
  const material = materialsById(protocol.materials.items).get(source.materialId);
  return source.kind === 'material'
    ? material
    : material?.instances?.rows.find(row => row.id === source.instanceId);
}

export function valueSourceUnits(
  protocol: Pick<Protocol, 'materials'>,
  source: ValueSource
): readonly string[] | undefined {
  if (source.kind === 'material' || source.kind === 'instance') {
    const owner = sourceOwner(protocol, source);
    return owner ? fieldPlace(owner, source.field).units : [];
  }
  return source.kind === 'roundTo' || (source.kind === 'series' && source.field !== 'top')
    ? []
    : undefined;
}

export function seriesTopUnits(
  protocol: SavedNumbers,
  series: Pick<StepSeries, 'top'>
): readonly string[] | undefined {
  const { id } = readReference(series.top);
  if (id === undefined) return undefined;
  const source = valueSourceOf(protocol, id);
  return source ? valueSourceUnits(protocol, source) : [];
}

function writeSeriesTopUnit(draft: Protocol, seriesId: string, unit: string): void {
  const series = draft.series[seriesId];
  if (!series || !('top' in series)) return;
  const { id } = readReference(series.top);
  if (id === undefined) {
    setSeriesTopUnit(draft, seriesId, unit);
    return;
  }
  const named = valueSourceOf(draft, id);
  if (named) writeValueSourceUnit(draft, named, unit);
}

export function writeValueSourceUnit(draft: Protocol, source: ValueSource, unit: string): void {
  if (source.kind === 'item') setValueUnit(draft, source.itemId, unit);
  else if (source.kind === 'plate') setPlateRowUnit(draft, source.row, unit);
  else if (source.kind === 'recipe') {
    editRecipeEntry(draft, source.materialId, source.entryId, { unit });
  } else if (source.kind === 'series' && source.field === 'top') {
    for (const seriesId of source.seriesIds) writeSeriesTopUnit(draft, seriesId, unit);
  } else if (source.kind === 'material' || source.kind === 'instance') {
    const owner = sourceOwner(draft, source);
    if (owner && fieldPlace(owner, source.field).units.includes(unit)) {
      owner.units[source.field.key] = unit;
    }
  }
}

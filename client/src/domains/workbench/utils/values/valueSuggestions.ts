import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { canBeMaterialValue, fieldLabel, materialFields } from '../materials/materialCatalog';
import { plateMaterialOf } from '../materials/plateLinks';
import {
  CELLS_PER_WELL,
  FINAL_CONCENTRATION,
  VOLUME_PER_WELL,
  WELLS,
  type Term,
} from '../terms/termList';

import { columnKey } from './valueNames';
import { isCellCountSource } from './valueSources';
import { cellSource, type ValueTableRow } from './valueTable';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export type ValueSuggestion =
  | { kind: 'field'; materialField: string; label: string }
  | { kind: 'value'; name: string; value: string; unit: string; label: string };

type SuggestionRow = readonly [name: string, unit?: string];

const suggested = (term: Term): SuggestionRow => [term.word, term.unit];

const USUAL_VALUES: Readonly<Record<string, readonly SuggestionRow[]>> = {
  bio: [suggested(WELLS), suggested(CELLS_PER_WELL), suggested(VOLUME_PER_WELL)],
  ab: [suggested(VOLUME_PER_WELL), ['Tests']],
  chem: [[FINAL_CONCENTRATION.word, 'µM'], suggested(VOLUME_PER_WELL), ['Fold', 'X'], ['Points']],
  mix: [suggested(VOLUME_PER_WELL)],
  other: [suggested(VOLUME_PER_WELL)],
};

const hasPlateMapFor = (
  { plateMaps, materials }: Pick<Protocol, 'plateMaps' | 'materials'>,
  material: MaterialItem
) => plateMaps.some(plateMap => plateMaterialOf(plateMap, plateMaps, materials.items) === material);

export function valueSuggestions(
  protocol: Pick<Protocol, 'plateMaps' | 'materials'>,
  { material, status, cells }: Pick<ValueTableRow, 'material' | 'status' | 'cells'>
): ValueSuggestion[] {
  if (status === 'removed') return [];
  const onRow = new Set(cells.map(cell => cell.columnKey));
  const isFree = (label: string) => !onRow.has(columnKey(label));
  const isCounted = cells.some(cell => {
    const source = cellSource(cell);
    return source !== undefined && isCellCountSource(source);
  });
  const ownFields: ValueSuggestion[] =
    material && material.type !== 'Plate'
      ? materialFields(material)
          .filter(definition => canBeMaterialValue(definition, isCounted))
          .map(
            (definition): ValueSuggestion => ({
              kind: 'field',
              materialField: definition.key,
              label: fieldLabel(material, definition),
            })
          )
          .filter(suggestion => isFree(suggestion.label))
      : [];
  const ownLabels = new Set(ownFields.map(suggestion => normalizeMaterialKey(suggestion.label)));
  const usual: readonly SuggestionRow[] = !material
    ? USUAL_VALUES['mix']
    : material.type === 'Plate'
      ? hasPlateMapFor(protocol, material)
        ? []
        : [['Wells used']]
      : (USUAL_VALUES[material.group] ?? USUAL_VALUES['other']);
  return [
    ...ownFields,
    ...usual
      .filter(([name]) => isFree(name) && !ownLabels.has(normalizeMaterialKey(name)))
      .map(
        ([name, unit = '']): ValueSuggestion => ({
          kind: 'value',
          name,
          value: '',
          unit,
          label: name,
        })
      ),
  ];
}

import { dilutionCalculationNames } from '../dilutions/dilutionCalculations';
import { flowCytometryCalculationNames } from '../flowCytometry/flowCytometryNames';
import { cellCalculationNames } from '../materials/cellCalculations';
import { cellCountNames, countSubjects } from '../materials/cellCounts';
import {
  fieldName,
  fieldUnit,
  isMaterialValue,
  materialFields,
  materialGroup,
  materialLabel,
  materialValueId,
} from '../materials/materialCatalog';
import { setAsideIdsOf, shortNameOf, materialsById } from '../materials/materialLookup';
import { recipeCalculationNames } from '../materials/materialRecipeCalculations';
import { moiCalculationNames } from '../materials/moiCalculations';
import { linkOwner, ownerNamed } from '../materials/plateLinks';
import { readsSeriesFromBoard } from '../plateMap/cellRatios';
import {
  isOneOfSeveralPlates,
  materialSampleCounts,
  PLATE_TOTAL_LEAD,
  plateAmounts,
  plateCountName,
  plateMapCounts,
  type PlateMapCount,
} from '../plateMap/plateMapNames';
import { boardKind } from '../terms/savedTerms';
import { WELLS, SAMPLE_PLURALS } from '../terms/termList';
import { termOfName } from '../terms/termLookup';
import { valueRowName } from '../values/valueEdits';
import { GENERAL, joinValueName } from '../values/valueNames';

import {
  calculateBoard,
  nameKey,
  takenNameKeys,
  type BoardName,
  type SolvedBoard,
} from './boardCalculation';
import { calculationFullName } from './calculationEdits';

import type { CardTarget } from '../cards/createCard';
import type {
  MaterialItem,
  PlateLine,
  PlateMap,
  Protocol,
  ProtocolCalculations,
  ProtocolValues,
  SavedTerm,
} from '@odysseus/shared-schemas';

function materialNames(
  materials: readonly MaterialItem[],
  setAsideIds: ReadonlySet<string>,
  cellMaterialIds: ReadonlySet<string>
): BoardName[] {
  return materials.flatMap(item => {
    const isSetAside = setAsideIds.has(item.id);
    const isCounted = cellMaterialIds.has(item.id);
    const numbers = materialFields(item).filter(definition =>
      isMaterialValue(item, definition, isCounted)
    );
    const shownName = shortNameOf(item);
    const entry: BoardName = {
      kind: 'item',
      id: item.id,
      name: item.name,
      ...(shownName && { shownName }),
      groupTitle: materialGroup(item.group).label,
      hint: numbers[0] ? fieldName(item, numbers[0]) : '',
      label: materialLabel(item),
      isSetAside,
    };
    const values = numbers.map((definition): BoardName => {
      const unit = fieldUnit(item, definition);
      const term = termOfName(definition.nameByUnit?.[unit] ?? definition.label, unit);
      return {
        kind: 'value',
        id: materialValueId(item.id, definition.key),
        name: fieldName(item, definition),
        value: item.values[definition.key] ?? '',
        unit,
        isSetAside,
        kindOf: boardKind(term, item.id),
      };
    });
    return [entry, ...values];
  });
}

const looseOwner = (protocol: Protocol, term: SavedTerm | undefined) =>
  term?.of ? ownerNamed(protocol, term.of) : GENERAL;

function valueNames(
  protocol: Protocol,
  values: ProtocolValues,
  materials: ReadonlyMap<string, MaterialItem>
): BoardName[] {
  return values.items.flatMap((item): BoardName[] => {
    if ('materialField' in item) return [];
    const valueRow = values.rows.find(candidate => candidate.id === item.row);
    const owner = !valueRow
      ? looseOwner(protocol, item.term)
      : 'materialId' in valueRow
        ? valueRow.materialId
        : valueRow.id;
    return [
      {
        kind: 'value',
        id: item.id,
        name: valueRow ? joinValueName(valueRowName(valueRow, materials), item.name) : item.name,
        value: item.value,
        unit: item.unit,
        kindOf: boardKind(item.term, owner),
      },
    ];
  });
}

function plateMapNames(protocol: Protocol, plateMap: PlateMap): BoardName[] {
  const ownerOf = (painted: PlateLine['values'][number] | undefined, subject: string) =>
    painted ? linkOwner(protocol, painted, subject) : GENERAL;
  const isPerPlate = isOneOfSeveralPlates(protocol.plateMaps);
  const counts = plateMapCounts(plateMap).map(
    (count): BoardName => ({
      kind: 'count',
      id: `${plateMap.id}:${count.key}`,
      name: plateCountName(count.name, plateMap, protocol.plateMaps),
      count: count.count,
      kindOf: isPerPlate ? undefined : boardKind(count.term, ownerOf(count.painted, count.subject)),
    })
  );
  const amounts = plateAmounts(plateMap).map(
    (amount): BoardName => ({
      kind: 'value',
      id: `${plateMap.id}:${amount.key}`,
      name: amount.name,
      value: amount.value,
      unit: amount.unit,
      kindOf: boardKind(amount.term, ownerOf(amount.painted, amount.subject)),
    })
  );
  return [...counts, ...amounts];
}

const calculationNames = (
  protocol: Protocol,
  calculations: ProtocolCalculations,
  materials: ReadonlyMap<string, MaterialItem>
): BoardName[] =>
  calculations.items.map(item => ({
    kind: 'calculation',
    id: item.id,
    name: calculationFullName(item, materials),
    formula: item.formula,
    unit: item.unit,
    kindOf: boardKind(item.term, item.materialId ?? looseOwner(protocol, item.term)),
  }));

function wellCountNames(
  protocol: Protocol,
  taken: readonly BoardName[],
  materials: readonly MaterialItem[]
) {
  const takenKeys = takenNameKeys(taken);
  return [...materialSampleCounts(protocol.plateMaps, materials)].flatMap(([material, byNoun]) =>
    [...byNoun].flatMap(([noun, count]): BoardName[] => {
      const plural = SAMPLE_PLURALS[noun];
      const name = `${material.name.trim()} ${plural}`;
      return takenKeys.has(nameKey(name))
        ? []
        : [
            {
              kind: 'count',
              id: `${material.id}:${plural}`,
              name,
              count,
              kindOf: { term: WELLS.key, noun, owner: material.id },
            },
          ];
    })
  );
}

const PAINTED_TOTAL_LEAD = 'painted:';

const plateTotalId = (count: PlateMapCount): string => {
  if (count.kind === 'value') return `${PAINTED_TOTAL_LEAD}${count.key}`;
  if (count.kind === 'used') return `${PLATE_TOTAL_LEAD}used:${count.term?.noun ?? ''}`;
  return `${PLATE_TOTAL_LEAD}${count.key}`;
};

function plateTotalNames(protocol: Protocol, taken: readonly BoardName[]): BoardName[] {
  if (!isOneOfSeveralPlates(protocol.plateMaps)) return [];
  const takenKeys = takenNameKeys(taken);
  const totals = new Map<string, Extract<BoardName, { kind: 'count' }>>();
  for (const plateMap of protocol.plateMaps) {
    for (const count of plateMapCounts(plateMap)) {
      const key = nameKey(count.name);
      if (takenKeys.has(key)) continue;
      const total = totals.get(key);
      if (total) {
        total.count += count.count;
        continue;
      }
      totals.set(key, {
        kind: 'count',
        id: plateTotalId(count),
        name: count.name,
        count: count.count,
        kindOf: boardKind(
          count.term,
          count.painted ? linkOwner(protocol, count.painted, count.subject) : GENERAL
        ),
      });
    }
  }
  return [...totals.values()];
}

const setIn = (entries: readonly BoardName[], origin: CardTarget) =>
  entries.map(entry => ({ ...entry, origin }));

const NO_NAMES = calculateBoard([]);

export function collectBoardNames(protocol: Protocol): BoardName[] {
  const first = boardNamesReading(protocol, NO_NAMES);
  return readsSeriesFromBoard(protocol.series)
    ? boardNamesReading(protocol, calculateBoard(first))
    : first;
}

function boardNamesReading(protocol: Protocol, board: SolvedBoard): BoardName[] {
  const materials = protocol.materials.items.filter(item => item.name.trim());
  const setAsideIds = setAsideIdsOf(protocol.materials.items);
  const byId = materialsById(materials);
  const subjects = countSubjects(protocol, board);
  const cellMaterialIds = new Set(subjects.map(subject => subject.material.id));
  const cardNames = [
    ...setIn(materialNames(materials, setAsideIds, cellMaterialIds), { type: 'materials' }),
    ...setIn(valueNames(protocol, protocol.values, byId), { type: 'values' }),
    ...setIn(calculationNames(protocol, protocol.calculations, byId), {
      type: 'calculations',
    }),
    ...protocol.plateMaps.flatMap(plateMap =>
      setIn(plateMapNames(protocol, plateMap), { type: 'plateMap', shows: plateMap.id })
    ),
  ];
  const wellCounts = wellCountNames(protocol, cardNames, materials);
  const ownNames = [
    ...cardNames,
    ...wellCounts,
    ...plateTotalNames(protocol, [...cardNames, ...wellCounts]),
    ...cellCountNames(subjects, cardNames),
  ];
  const dilutions = dilutionCalculationNames(protocol, ownNames, board);
  const generated = [
    ...ownNames,
    ...recipeCalculationNames(protocol, ownNames),
    ...dilutions,
    ...cellCalculationNames(protocol, ownNames, dilutions, board),
  ];
  const withMoi = [...generated, ...moiCalculationNames(protocol, generated, board)];
  return [...withMoi, ...flowCytometryCalculationNames(protocol, withMoi)];
}

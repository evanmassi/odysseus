import { isWellFilled } from '@odysseus/shared-schemas';

import { nameKey } from '../formulas/boardCalculation';
import { materialsById } from '../materials/materialLookup';
import { valueRowName } from '../values/valueEdits';
import { joinValueName } from '../values/valueNames';

import { plateAmounts } from './plateMapNames';
import { forgetStainOf } from './stainLayout';

import type { Protocol } from '@odysseus/shared-schemas';

export function forgetStainsOfEmptiedWells(draft: Protocol, before: Protocol): void {
  for (const plateMap of draft.plateMaps) {
    const was = before.plateMaps.find(candidate => candidate.id === plateMap.id);
    if (!was) continue;
    const emptied = Object.keys(was.samples).filter(
      key => isWellFilled(was, key) && !isWellFilled(plateMap, key)
    );
    if (emptied.length) forgetStainOf(plateMap, new Set(emptied), was);
  }
}

const paintedSeriesIds = (protocol: Protocol): Set<string> =>
  new Set(
    protocol.plateMaps.flatMap(plateMap =>
      Object.values(plateMap.samples).flatMap(lines =>
        Object.values(lines).flatMap(cell => (cell.seriesId === undefined ? [] : [cell.seriesId]))
      )
    )
  );

export function forgetSeriesOfEmptiedWells(draft: Protocol, before: Protocol): void {
  const stillPainted = paintedSeriesIds(draft);
  for (const seriesId of paintedSeriesIds(before)) {
    const series = draft.series[seriesId];
    if (!series || stillPainted.has(seriesId)) continue;
    const isNamedByMaterial =
      'top' in series && draft.materials.items.some(item => item.id === series.materialId);
    if (!isNamedByMaterial) delete draft.series[seriesId];
  }
}

export function removeValuesTwinnedByPlate(
  draft: Protocol,
  knownNames: ReadonlyMap<string, string>
): void {
  const newPlateNames = new Set(
    draft.plateMaps.flatMap(plateMap =>
      plateAmounts(plateMap)
        .filter(amount => knownNames.get(`${plateMap.id}:${amount.key}`) !== amount.name)
        .map(amount => nameKey(amount.name))
    )
  );
  if (!newPlateNames.size) return;
  const materials = materialsById(draft.materials.items);
  const { values } = draft;
  values.items = values.items.filter(item => {
    if ('materialField' in item) return true;
    const valueRow = values.rows.find(candidate => candidate.id === item.row);
    const fullName = valueRow
      ? joinValueName(valueRowName(valueRow, materials), item.name)
      : item.name;
    return !newPlateNames.has(nameKey(fullName));
  });
}

export function forgetUnusedControls(draft: Protocol): void {
  const used = new Set(draft.plateMaps.flatMap(plateMap => Object.values(plateMap.control)));
  draft.controls = draft.controls.filter(control => used.has(control.id));
}

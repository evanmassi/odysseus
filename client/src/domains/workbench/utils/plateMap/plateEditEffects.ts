import { nameKey } from '../formulas/boardCalculation';
import { materialsById, valueRowName } from '../values/valueEdits';
import { joinValueName } from '../values/valueNames';

import { plateAmounts } from './plateMapNames';
import { forgetStainOf } from './stainLayout';
import { isWellFilled } from './wellSelection';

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
  const materials = materialsById(draft);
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

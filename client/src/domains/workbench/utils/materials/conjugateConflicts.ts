import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { dosedRows } from '../flowCytometry/flowCytometryPanel';

import { CONJUGATE_FIELD } from './materialCatalog';
import { findFluorName, isNonFluorConjugate } from './materialGuesser';
import { materialsById } from './materialLookup';

import type { FlowCytometryPanel, MaterialItem } from '@odysseus/shared-schemas';

export interface ConjugateConflict {
  color: string;
  panelId: string;
  panel: string;
  items: MaterialItem[];
}

const ISOTYPE_CONTROL = 'Isotype control';

export function conjugateConflicts(
  items: readonly MaterialItem[],
  flowCytometryPanels: readonly FlowCytometryPanel[]
): ConjugateConflict[] {
  const byId = materialsById(items);
  return flowCytometryPanels.flatMap(panel => {
    const sharing = new Map<string, ConjugateConflict>();
    const onPanel = new Set(dosedRows(panel).map(row => row.materialId));
    for (const item of [...onPanel].flatMap(id => byId.get(id) ?? [])) {
      const conjugate = (item.values[CONJUGATE_FIELD] ?? '').trim();
      if (!conjugate || item.type === ISOTYPE_CONTROL || isNonFluorConjugate(conjugate)) {
        continue;
      }
      const color = findFluorName(conjugate) ?? conjugate;
      const key = normalizeMaterialKey(color);
      const conflict = sharing.get(key) ?? {
        color,
        panelId: panel.id,
        panel: panel.title.trim(),
        items: [],
      };
      conflict.items.push(item);
      sharing.set(key, conflict);
    }
    return [...sharing.values()].filter(conflict => conflict.items.length > 1);
  });
}

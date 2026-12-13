import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { CONJUGATE_FIELD } from '../materials/materialCatalog';

import type { MaterialItem, Protocol, ProtocolFluor } from '@odysseus/shared-schemas';

const copyOf = ({ name, lasers, peak }: ProtocolFluor): ProtocolFluor => ({
  name: name.trim(),
  lasers: [...lasers],
  peak,
});

export function keepFluorInFile(draft: Protocol, fluor: ProtocolFluor): void {
  const key = normalizeMaterialKey(fluor.name);
  if (draft.fluors.some(kept => normalizeMaterialKey(kept.name) === key)) return;
  draft.fluors.push(copyOf(fluor));
}

export function saveFluorInFile(
  draft: Protocol,
  fluor: ProtocolFluor,
  savedName = fluor.name
): void {
  const savedKey = normalizeMaterialKey(savedName);
  const replacedKeys = [savedKey, normalizeMaterialKey(fluor.name)];
  const saved = copyOf(fluor);
  draft.fluors = [
    ...draft.fluors.filter(kept => !replacedKeys.includes(normalizeMaterialKey(kept.name))),
    saved,
  ];
  for (const { values } of draft.materials.items) {
    if (normalizeMaterialKey(values[CONJUGATE_FIELD] ?? '') === savedKey) {
      values[CONJUGATE_FIELD] = saved.name;
    }
  }
}

export function keepFluorsUsedBy(
  draft: Protocol,
  items: readonly MaterialItem[],
  known: readonly ProtocolFluor[]
): void {
  for (const item of items) {
    const key = normalizeMaterialKey(item.values[CONJUGATE_FIELD] ?? '');
    const fluor = key
      ? known.find(candidate => normalizeMaterialKey(candidate.name) === key)
      : undefined;
    if (fluor) keepFluorInFile(draft, fluor);
  }
}

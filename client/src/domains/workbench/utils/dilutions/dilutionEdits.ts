import { materialFields } from '../materials/materialCatalog';
import { showMaterialField, writeMaterialField } from '../materials/materialItems';
import { ensureMaterial } from '../materials/materialLookup';
import { writeSetting } from '../values/valueSettings';

import { runMaterial } from './dilutionStock';

import type { SharedPrepField } from './dilutionPrep';
import type { DilutionRun } from './dilutionRuns';
import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export function recordOnMaterial(
  draft: Protocol,
  subject: string,
  field: string,
  value: string,
  unit: string,
  createMaterial: (name: string) => MaterialItem
): void {
  const material = ensureMaterial(draft, subject, createMaterial);
  const definition = materialFields(material).find(candidate => candidate.key === field);
  if (definition) writeMaterialField(material, definition, value);
  else {
    material.values[field] = value;
    showMaterialField(material, field);
  }
  material.units[field] = unit;
}

export function setSharedPrepValue(
  draft: Protocol,
  run: Pick<DilutionRun, 'links' | 'subject'>,
  { key, edit }: SharedPrepField,
  value: string,
  pageId: string
): void {
  const material = key === 'totalWellVolume' ? undefined : runMaterial(draft, run);
  writeSetting(draft, edit, value, material, pageId);
}

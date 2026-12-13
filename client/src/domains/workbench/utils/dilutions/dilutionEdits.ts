import { materialFields } from '../materials/materialCatalog';
import { ensureMaterial, showMaterialField, writeMaterialField } from '../materials/materialItems';
import { materialNamed } from '../materials/materialLookup';
import { writeSetting } from '../values/valueSettings';

import { runMaterial } from './dilutionStock';

import type { DilutionDefault, SharedPrepField } from './dilutionPrep';
import type { DilutionRun } from './dilutionRuns';
import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export function recordOnMaterial(
  draft: Protocol,
  subject: string,
  field: string,
  value: string,
  unit: string,
  createMaterial: (name: string) => MaterialItem,
  pageId: string
): void {
  const record = (material: MaterialItem): MaterialItem => {
    const definition = materialFields(material).find(candidate => candidate.key === field);
    if (definition) writeMaterialField(material, definition, value);
    else {
      material.values[field] = value;
      showMaterialField(material, field);
    }
    material.units[field] = unit;
    return material;
  };
  const listed = materialNamed(draft, subject);
  if (listed) record(listed);
  else ensureMaterial(draft, subject, name => record(createMaterial(name)), pageId);
}

export function setSharedPrepValue(
  draft: Protocol,
  run: Pick<DilutionRun, 'links' | 'subject'>,
  { edit }: SharedPrepField,
  value: string,
  pageId: string
): void {
  writeSetting(draft, edit, value, runMaterial(draft, run), pageId);
}

export const setDilutionDefault = (
  draft: Protocol,
  { edit }: DilutionDefault,
  value: string,
  pageId: string
): void => writeSetting(draft, edit, value, undefined, pageId);

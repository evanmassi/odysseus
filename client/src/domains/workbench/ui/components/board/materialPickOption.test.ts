import { SHORT_NAME_FIELD } from '../../../utils/materials/materialCatalog';

import { materialPickOption } from './materialPickOption';

import type { MaterialItem } from '@odysseus/shared-schemas';

const item = (name: string, shortName?: string): MaterialItem => ({
  id: 'm',
  group: 'media',
  type: 'Medium',
  name,
  shownFields: shortName ? [SHORT_NAME_FIELD] : [],
  values: shortName ? { [SHORT_NAME_FIELD]: shortName } : {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

describe('materialPickOption', () => {
  it('shows the short name, with the full name beneath it', () => {
    expect(
      materialPickOption(item('ImmunoCult-XF T Cell Expansion Medium', 'Immunocult XF'))
    ).toEqual({
      value: 'm',
      label: 'Immunocult XF',
      description: 'ImmunoCult-XF T Cell Expansion Medium',
    });
  });

  it('shows the name alone when there is no short name', () => {
    expect(materialPickOption(item('RPMI 1640 '))).toEqual({ value: 'm', label: 'RPMI 1640' });
  });
});

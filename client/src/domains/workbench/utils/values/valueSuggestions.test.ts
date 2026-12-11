import { valueSuggestions } from './valueSuggestions';

import type { MaterialItem, PlateMap, Protocol } from '@odysseus/shared-schemas';

const plate = (id: string, name: string) =>
  ({
    id,
    group: 'supplies',
    type: 'Plate',
    name,
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  }) as unknown as MaterialItem;

const protocolWith = (materials: MaterialItem[], titles: string[]) =>
  ({
    materials: { items: materials, customGroups: [] },
    plateMaps: titles.map(title => ({ id: title, title }) as PlateMap),
    values: { rows: [], items: [] },
  }) as unknown as Protocol;

const suggestedFor = (protocol: Protocol, material: MaterialItem) =>
  valueSuggestions(protocol, { id: `row-${material.id}`, materialId: material.id }, material).map(
    suggestion => suggestion.label
  );

describe('suggestions for a plate', () => {
  const plates = [plate('m-96', '96-well U-bottom plate'), plate('m-384', '384-well plate')];

  it('offers Wells used only to the plate no plate map is named for', () => {
    const protocol = protocolWith(plates, ['384-well plate']);
    expect(suggestedFor(protocol, plates[0])).toEqual(['Wells used']);
    expect(suggestedFor(protocol, plates[1])).toEqual([]);
  });

  it('takes the one plate a protocol lists as the plate its one plate map shows', () => {
    expect(suggestedFor(protocolWith([plates[0]], ['Assay plate map']), plates[0])).toEqual([]);
  });

  it('never takes a plate with no name as named in a plate map', () => {
    const unnamed = plate('m-blank', ' ');
    const protocol = protocolWith(
      [unnamed, ...plates],
      ['384-well plate', '96-well U-bottom plate']
    );
    expect(suggestedFor(protocol, unnamed)).toEqual(['Wells used']);
  });
});

import { blankProtocol } from '../protocolFile/blankProtocol';

import { materialFromGuess } from './materialItems';
import {
  addKitPart,
  addUsualParts,
  inheritedKitLot,
  kitTargetsOf,
  moveIntoKit,
} from './materialKits';
import { goneFromMaterials, listedMaterials } from './materialLookup';
import { EMPTY_LAB_MEMORY } from './materialMemory';
import { namedTarget } from './plateLinks';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const material = (group: string, type: string, name: string): MaterialItem =>
  materialFromGuess({ group, type, name, values: {}, why: '', source: 'list' }, EMPTY_LAB_MEMORY);

const withMaterials = (...items: MaterialItem[]): Protocol => {
  const protocol = blankProtocol();
  protocol.materials.items = items;
  return protocol;
};

const namesOf = (protocol: Protocol) => protocol.materials.items.map(item => item.name);

describe('kit parts', () => {
  it('moves a material under a kit, after the kit and its earlier parts', () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const plate = material('supplies', 'Plate', 'MULTI-SPOT plate');
    const buffer = material('chem', 'Detection reagent', 'Read Buffer T');
    const other = material('media', 'Buffer', 'PBS');
    const protocol = withMaterials(kit, other, plate, buffer);
    moveIntoKit(protocol, plate.id, kit.id);
    moveIntoKit(protocol, buffer.id, kit.id);
    expect(namesOf(protocol)).toEqual(['V-PLEX Panel', 'MULTI-SPOT plate', 'Read Buffer T', 'PBS']);
    expect(protocol.materials.items[1].kitId).toBe(kit.id);
  });

  it('keeps kits one level deep and only nests under a kit', () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const otherKit = material('kits', 'Kit', 'RNeasy Mini Kit');
    const plate = material('supplies', 'Plate', 'MULTI-SPOT plate');
    const protocol = withMaterials(kit, otherKit, plate);
    moveIntoKit(protocol, plate.id, kit.id);
    moveIntoKit(protocol, kit.id, otherKit.id);
    moveIntoKit(protocol, otherKit.id, plate.id);
    expect([kit.kitId, otherKit.kitId, plate.kitId]).toEqual([undefined, undefined, kit.id]);
  });

  it('adds a part by name, reusing a loose material already listed', () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const diluent = material('media', 'Buffer', 'Diluent 2');
    const protocol = withMaterials(diluent, kit);
    const create = (name: string) => material('chem', 'Detection reagent', name);
    expect(addKitPart(protocol, kit.id, 'diluent 2', create)).toBe(diluent.id);
    const createdId = addKitPart(protocol, kit.id, 'Read Buffer T', create);
    expect(namesOf(protocol)).toEqual(['V-PLEX Panel', 'Diluent 2', 'Read Buffer T']);
    expect(protocol.materials.items.find(item => item.id === createdId)?.kitId).toBe(kit.id);
  });

  it('brings back a part by name when it was set aside, and leaves other kits their parts', () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const otherKit = material('kits', 'Kit', 'RNeasy Mini Kit');
    const ownPart = { ...material('media', 'Buffer', 'Diluent 2'), isSetAside: true };
    const loose = { ...material('supplies', 'Plate', 'MULTI-SPOT plate'), isSetAside: true };
    const othersPart = { ...material('media', 'Buffer', 'Wash buffer'), isSetAside: true };
    ownPart.kitId = kit.id;
    othersPart.kitId = otherKit.id;
    const protocol = withMaterials(kit, ownPart, loose, otherKit, othersPart);
    const create = (name: string) => material('chem', 'Detection reagent', name);
    expect(addKitPart(protocol, kit.id, 'diluent 2', create)).toBe(ownPart.id);
    expect(addKitPart(protocol, kit.id, 'MULTI-SPOT plate', create)).toBe(loose.id);
    addKitPart(protocol, kit.id, 'Wash buffer', create);
    expect(protocol.materials.items.map(item => [item.name, item.kitId, item.isSetAside])).toEqual([
      ['V-PLEX Panel', undefined, false],
      ['Diluent 2', kit.id, false],
      ['MULTI-SPOT plate', kit.id, false],
      ['Wash buffer', kit.id, false],
      ['RNeasy Mini Kit', undefined, false],
      ['Wash buffer', otherKit.id, true],
    ]);
  });

  it('brings back a default part of the kit that was set aside instead of adding another', () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const part = { ...material('media', 'Buffer', 'Diluent 2'), isSetAside: true, kitId: kit.id };
    const protocol = withMaterials(kit, part);
    const defaults = [material('media', 'Buffer', 'Diluent 2')];
    expect(addUsualParts(protocol, kit.id, 'V-PLEX', defaults)).toEqual([part.id]);
    expect(protocol.materials.items.map(item => [item.name, item.isSetAside])).toEqual([
      ['V-PLEX Panel', false],
      ['Diluent 2', false],
    ]);
  });

  it('covers its parts while it is set aside, so they are not listed or linked', () => {
    const kit = { ...material('kits', 'Immunoassay kit', 'V-PLEX Panel'), isSetAside: true };
    const part = { ...material('media', 'Buffer', 'Diluent 2'), kitId: kit.id };
    const other = material('media', 'Buffer', 'PBS');
    const protocol = withMaterials(kit, part, other);
    const links = [{ materialId: part.id, name: part.name }];
    expect(listedMaterials(protocol).map(item => item.name)).toEqual(['PBS']);
    expect(goneFromMaterials(protocol.materials.items, part.id)).toBe('set aside in Materials');
    expect(namedTarget(protocol, { links }, 'Diluent 2')).toBeUndefined();
    kit.isSetAside = false;
    expect(listedMaterials(protocol)).toHaveLength(3);
    expect(namedTarget(protocol, { links }, 'Diluent 2')?.material.id).toBe(part.id);
  });

  it("shows the kit's lot until a part has its own", () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const part = material('media', 'Buffer', 'Diluent 2');
    kit.values['lot'] = 'K0081234';
    expect(inheritedKitLot(part, kit)).toBe('K0081234');
    part.values['lot'] = 'D111';
    expect(inheritedKitLot(part, kit)).toBe('');
    part.values['lot'] = '';
    part.instances = {
      label: 'Lots',
      shownFields: [],
      customFields: [],
      rows: [{ id: 'd112', name: 'D112', values: {}, units: {} }],
    };
    expect(inheritedKitLot(part, kit)).toBe('');
  });

  it('offers a kit as a place to move a material into', () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const plate = material('supplies', 'Plate', 'MULTI-SPOT plate');
    const tips = material('supplies', 'Tips', '200 µL tips');
    const protocol = withMaterials(kit, plate, tips);
    moveIntoKit(protocol, plate.id, kit.id);
    expect(kitTargetsOf(protocol)).toEqual([{ value: kit.id, label: 'V-PLEX Panel · Parts' }]);
  });
});

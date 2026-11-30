import { blankProtocol } from '../protocolFile/blankProtocol';

import { materialFromGuess } from './materialItems';
import { addKitPart, inheritedKitLot, kitTargetsOf, moveIntoKit, tablePeers } from './materialKits';
import { EMPTY_LAB_MEMORY } from './materialMemory';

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

  it("shows the kit's lot until a part has its own", () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const part = material('media', 'Buffer', 'Diluent 2');
    kit.values['lot'] = 'K0081234';
    expect(inheritedKitLot(part, kit)).toBe('K0081234');
    part.values['lot'] = 'D111';
    expect(inheritedKitLot(part, kit)).toBe('');
  });

  it("places a part among its kit's parts and a loose material among its group", () => {
    const kit = material('kits', 'Immunoassay kit', 'V-PLEX Panel');
    const plate = material('supplies', 'Plate', 'MULTI-SPOT plate');
    const tips = material('supplies', 'Tips', '200 µL tips');
    const protocol = withMaterials(kit, plate, tips);
    moveIntoKit(protocol, plate.id, kit.id);
    const [, part, loose] = protocol.materials.items;
    expect(tablePeers(protocol.materials.items, part).map(item => item.name)).toEqual([
      'MULTI-SPOT plate',
    ]);
    expect(tablePeers(protocol.materials.items, loose).map(item => item.name)).toEqual([
      '200 µL tips',
    ]);
    expect(kitTargetsOf(protocol)).toEqual([{ value: kit.id, label: 'V-PLEX Panel · Parts' }]);
  });
});

import { produce } from 'immer';

import { linkPlateNames } from '../materials/renameFollowing';

import { plateMapWith } from './fixtures/plateMaps';
import { lineValueCounts, materialWellCounts, plateAmounts, plateMapCounts } from './plateMapNames';

import type { MaterialItem, PlateLine, PlateMap, Protocol } from '@odysseus/shared-schemas';

const plateMap = (content: Partial<PlateMap>): PlateMap =>
  plateMapWith({ plates: [{ id: 'p1', labware: '96', name: '' }], ...content });

const line = (id: string, texts: string[], role: PlateLine['role'] = 'auto'): PlateLine => ({
  id,
  name: '',
  role,
  values: texts.map(text => ({ id: text, text })),
});

describe('plate map counts', () => {
  it('counts each color value across plates and other labware', () => {
    const card = plateMap({
      otherLabware: [{ id: 's1', labware: 'T75', count: 2 }],
      lines: [line('drug', ['Aspirin', 'Brufen'])],
      samples: {
        'p1:A1': { drug: { valueId: 'Aspirin' } },
        'p1:A2': { drug: { valueId: 'Aspirin' } },
        's1#1:1': { drug: { valueId: 'Brufen' } },
        'p1:A3': { drug: { unit: 'µM' } },
      },
    });
    expect(plateMapCounts(card).map(({ name, count }) => [name, count])).toEqual([
      ['Aspirin wells', 2],
      ['Brufen flasks', 1],
      ['Wells used', 2],
      ['Flasks used', 1],
      ['96-well plates', 1],
      ['T75 flasks', 2],
    ]);
  });

  const donorLine = (id: string): PlateLine => ({
    id,
    name: id,
    role: 'auto',
    values: [
      { id: `${id}-a`, text: 'Donor A' },
      { id: `${id}-b`, text: 'Donor B' },
    ],
  });
  const mixedDonors = plateMap({
    lines: [donorLine('responder'), donorLine('stimulator')],
    samples: {
      'p1:A1': { responder: { valueId: 'responder-a' }, stimulator: { valueId: 'stimulator-b' } },
      'p1:A2': { responder: { valueId: 'responder-b' }, stimulator: { valueId: 'stimulator-a' } },
      'p1:A3': { responder: { valueId: 'responder-a' }, stimulator: { valueId: 'stimulator-b' } },
    },
  });

  it('counts every well holding a name, across every line it sits on', () => {
    const counts = plateMapCounts(mixedDonors).filter(count => count.kind === 'value');
    expect(counts.map(({ name, count }) => [name, count])).toEqual([
      ['Donor A wells', 3],
      ['Donor B wells', 3],
    ]);
  });

  it('counts each line’s own wells for each of its names, for the legend', () => {
    expect(Object.fromEntries(lineValueCounts(mixedDonors))).toEqual({
      'responder-a': 2,
      'responder-b': 1,
      'stimulator-a': 1,
      'stimulator-b': 2,
    });
  });
});

describe('plate amounts', () => {
  it('splits an amount that differs by color value', () => {
    const card = plateMap({
      lines: [line('drug', ['Aspirin', 'Brufen']), line('stim', ['Anti-CD3'])],
      samples: {
        'p1:A1': {
          drug: { valueId: 'Aspirin' },
          stim: { valueId: 'Anti-CD3', amount: '1', unit: 'µg/mL' },
        },
        'p1:A2': {
          drug: { valueId: 'Brufen' },
          stim: { valueId: 'Anti-CD3', amount: '2', unit: 'µg/mL' },
        },
      },
    });
    expect(plateAmounts(card).map(({ name, value }) => [name, value])).toEqual([
      ['Anti-CD3 final conc. in Aspirin', '1'],
      ['Anti-CD3 final conc. in Brufen', '2'],
    ]);
  });
});

describe('an amount that differs with nothing else on the plate', () => {
  const cellsAt = (amounts: Record<string, string>, unit = 'cells') =>
    plateMap({
      lines: [line('cells', ['Raji'])],
      samples: Object.fromEntries(
        Object.entries(amounts).map(([well, amount]) => [
          `p1:${well}`,
          { cells: { valueId: 'Raji', amount, unit } },
        ])
      ),
    });
  const namesOf = (card: PlateMap) =>
    plateAmounts(card).map(({ name, value, source }) => [name, value, source.keys.length]);

  it('is named by the amount, smallest first', () => {
    expect(namesOf(cellsAt({ A1: '8e4', A2: '2e4', A3: '2e4' }))).toEqual([
      ['Raji cells/well at 2.00E+4', '2e4', 2],
      ['Raji cells/well at 8.00E+4', '8e4', 1],
    ]);
    expect(namesOf(cellsAt({ A1: '10', A2: '1' }, 'µM'))).toEqual([
      ['Raji final conc. at 1 µM', '1', 1],
      ['Raji final conc. at 10 µM', '10', 1],
    ]);
  });

  it('is one amount however the same number is typed', () => {
    expect(namesOf(cellsAt({ A1: '2e4', A2: '20,000' }))).toEqual([['Raji cells/well', '2e4', 2]]);
  });
});

describe('material well counts', () => {
  const wellCountOf = (card: PlateMap, material: MaterialItem) => {
    const unlinked = { materials: { items: [material], customGroups: [] }, plateMaps: [card] };
    const protocol = produce(unlinked as unknown as Protocol, linkPlateNames);
    const [linked] = protocol.materials.items;
    return materialWellCounts(protocol.plateMaps, [linked]).get(linked);
  };

  it('count wells by the short name in front of a note in parentheses', () => {
    const card = plateMap({
      lines: [line('stim', ['STX', 'None'])],
      samples: {
        'p1:A1': { stim: { valueId: 'STX' } },
        'p1:A2': { stim: { valueId: 'STX' } },
        'p1:A3': { stim: { valueId: 'None' } },
      },
    });
    const stimMaterial = {
      id: 'stim',
      name: 'STX (stim X description)',
      shownFields: [],
      values: {},
      isSetAside: false,
    } as unknown as MaterialItem;
    expect(wellCountOf(card, stimMaterial)).toBe(2);
  });

  it('count wells by the material short name', () => {
    const card = plateMap({
      lines: [line('media', ['ImmunoCult XF'])],
      samples: { 'p1:A1': { media: { valueId: 'ImmunoCult XF' } } },
    });
    const medium = {
      id: 'medium',
      name: 'ImmunoCult™-XF T Cell Expansion Medium',
      shownFields: ['short-name'],
      values: { 'short-name': 'ImmunoCult XF' },
      isSetAside: false,
    } as unknown as MaterialItem;
    expect(wellCountOf(card, medium)).toBe(1);
  });
});

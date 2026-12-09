import { indicatorColorOf, type PlateMap, type PlateMapCard } from '@odysseus/shared-schemas';

import {
  addPlateMap,
  addPlateMapCopy,
  applyLabware,
  duplicatePlateAsTab,
  duplicateOfTab,
  hasAnyLabware,
  labwareCountOf,
  newPlateMap,
  removePlateMap,
  wellsLostTo,
  withoutPlate,
  withLabwareCount,
  withPlateFormat,
} from './plateMapEdits';
import { plateMapTabs } from './plateMapTabs';

const plateMap = (): PlateMap => ({
  id: 'map',
  title: '',
  plates: [{ id: 'p', labware: '96', name: 'Day 1' }],
  otherLabware: [{ id: 's', labware: 'T75', count: 3 }],
  lines: [{ id: 'l', name: '', role: 'auto', values: [{ id: 'v', text: 'Drug' }] }],
  samples: {
    'p:H12': { l: { valueId: 'v' } },
    'p:A1': { l: { valueId: 'v' } },
    's#2:1': { l: { valueId: 'v' } },
  },
  seriesDirections: {},
  amountNames: {},
  stain: {},
  stainedIn: {},
});

const cardShowing = (plateMapId: string): PlateMapCard => ({
  id: 'card',
  type: 'plateMap',
  page: 'page',
  x: 0,
  y: 0,
  w: 6,
  h: 10,
  isCollapsed: false,
  shows: plateMapId,
  side: 'assay',
  activeTab: 1,
  showsReplicatesAsOne: true,
});

describe('plate map edits', () => {
  it('add and remove plates and other labware by count', () => {
    const card = plateMap();
    const more = withLabwareCount(card, '96', 2);
    expect(labwareCountOf(more, '96')).toBe(2);
    expect(withLabwareCount(card, 'T75', 1).otherLabware).toEqual([
      { id: 's', labware: 'T75', count: 1 },
    ]);
    expect(withLabwareCount(card, 'T75', 0).otherLabware).toEqual([]);
    expect(withLabwareCount(card, 'facs', 2).otherLabware).toHaveLength(2);
    expect(hasAnyLabware(withoutPlate(withLabwareCount(card, 'T75', 0), 'p'))).toBe(false);
  });

  it('count the filled wells a change would drop', () => {
    const card = plateMap();
    expect(wellsLostTo(card, withLabwareCount(card, 'T75', 2))).toBe(1);
    expect(wellsLostTo(card, withoutPlate(card, 'p'))).toBe(2);
  });

  it('drop wells that no longer fit and size the cards showing a new only plate', () => {
    const shown = plateMap();
    shown.stain = { 'p:A1': 'full', 's#2:1': 'fmo' };
    const card = cardShowing(shown.id);
    const next = withLabwareCount(withLabwareCount(shown, '96', 0), '6', 1);
    applyLabware({ cards: [card], plateMaps: [shown] }, shown.id, next);
    expect(Object.keys(shown.samples)).toEqual(['s#2:1']);
    expect(shown.stain).toEqual({ 's#2:1': 'fmo' });
    expect(card.w).toBe(4);
  });

  it('changes a plate to another size, keeping the wells that still exist on it', () => {
    const shown = plateMap();
    const card = cardShowing(shown.id);
    expect(wellsLostTo(shown, withPlateFormat(shown, 'p', '384'))).toBe(0);
    const smaller = withPlateFormat(shown, 'p', '24');
    expect(smaller.plates).toEqual([{ id: 'p', labware: '24', name: 'Day 1' }]);
    expect(wellsLostTo(shown, smaller)).toBe(1);
    applyLabware({ cards: [card], plateMaps: [shown] }, shown.id, smaller);
    expect(Object.keys(shown.samples).sort()).toEqual(['p:A1', 's#2:1']);
  });

  it('keeps the colors of what stays when a change clears the rest', () => {
    const shown: PlateMap = {
      ...plateMap(),
      otherLabware: [],
      lines: [
        {
          id: 'd',
          name: '',
          role: 'stripe',
          values: [
            { id: 'gone', text: 'D3128' },
            { id: 'kept', text: 'D2044' },
          ],
        },
      ],
      samples: { 'p:H12': { d: { valueId: 'gone' } }, 'p:A1': { d: { valueId: 'kept' } } },
    };
    const keptValue = () => shown.lines[0].values.find(value => value.id === 'kept');
    const before = indicatorColorOf(shown, keptValue());
    applyLabware({ cards: [], plateMaps: [shown] }, shown.id, withPlateFormat(shown, 'p', '24'));
    expect(shown.lines[0].values.map(value => value.id)).toEqual(['kept']);
    expect(indicatorColorOf(shown, keptValue())).toBe(before);
  });

  it('duplicates a plate tab into a new plate map with fresh well keys', () => {
    const card = plateMap();
    card.stain = { 'p:A1': 'full', 's#2:1': 'fmo' };
    const copy = duplicateOfTab(card, plateMapTabs(card)[0]);
    const [plate] = copy.plates;
    expect(plate).toMatchObject({ labware: '96', name: 'Day 1 copy' });
    expect(plate.id).not.toBe('p');
    expect(copy.otherLabware).toEqual([]);
    expect(Object.keys(copy.samples).sort()).toEqual([`${plate.id}:A1`, `${plate.id}:H12`]);
    expect(copy.stain).toEqual({ [`${plate.id}:A1`]: 'full' });
    expect(copy.id).not.toBe('map');
  });

  it('duplicates a plate into a new tab of the same card, sharing its series', () => {
    const card = plateMap();
    card.samples['p:B1'] = { l: { valueId: 'v', seriesId: 'ser', seriesPoint: 0 } };
    card.stain = { 'p:A1': 'full' };
    const copyTab = duplicatePlateAsTab(card, card.plates[0]);
    const [original, copy] = card.plates;
    expect(original.id).toBe('p');
    expect(copy).toMatchObject({ labware: '96', name: 'Day 1 copy' });
    expect(copyTab).toBe(1);
    expect(card.samples[`${copy.id}:A1`]).toEqual({ l: { valueId: 'v' } });
    expect(card.stain).toEqual({ 'p:A1': 'full', [`${copy.id}:A1`]: 'full' });
    expect(card.samples[`${copy.id}:B1`]['l'].seriesId).toBe('ser');
    expect(card.samples['s#2:1']).toEqual({ l: { valueId: 'v' } });
  });
});

describe('removePlateMap', () => {
  it('removes the plate map and closes only the cards showing it', () => {
    const kept = { ...plateMap(), id: 'other' };
    const draft = {
      plateMaps: [plateMap(), kept],
      cards: [cardShowing('map'), { ...cardShowing('other'), id: 'card-2' }, cardShowing('map')],
    };
    removePlateMap(draft, 'map');
    expect(draft.plateMaps).toEqual([kept]);
    expect(draft.cards.map(card => card.id)).toEqual(['card-2']);
  });
});

describe('addPlateMap', () => {
  const titles = (plateMaps: PlateMap[]) => plateMaps.map(plateMap => plateMap.title);

  it('leaves a lone plate map unnumbered, and numbers it 1 when a second arrives as 2', () => {
    const plateMaps: PlateMap[] = [];
    addPlateMap(plateMaps, newPlateMap());
    expect(titles(plateMaps)).toEqual(['']);
    addPlateMap(plateMaps, newPlateMap());
    addPlateMap(plateMaps, newPlateMap());
    expect(titles(plateMaps)).toEqual(['Plate map 1', 'Plate map 2', 'Plate map 3']);
  });

  it('fills a freed number, and never renames a title the scientist typed', () => {
    const plateMaps: PlateMap[] = [{ ...newPlateMap(), title: 'Plate map 2' }];
    addPlateMap(plateMaps, newPlateMap());
    addPlateMap(plateMaps, { ...newPlateMap(), title: 'P1' });
    addPlateMap(plateMaps, { ...newPlateMap(), title: 'P1' });
    expect(titles(plateMaps)).toEqual(['Plate map 2', 'Plate map 1', 'P1', 'P1 2']);
  });
});

describe('addPlateMapCopy', () => {
  const titles = (plateMaps: PlateMap[]) => plateMaps.map(plateMap => plateMap.title);

  it('names a copy for the map it came from, numbering a second copy', () => {
    const plateMaps: PlateMap[] = [];
    addPlateMap(plateMaps, newPlateMap());
    addPlateMap(plateMaps, newPlateMap());
    addPlateMapCopy(plateMaps, structuredClone(plateMaps[0]));
    addPlateMapCopy(plateMaps, structuredClone(plateMaps[0]));
    expect(titles(plateMaps)).toEqual([
      'Plate map 1',
      'Plate map 2',
      'Plate map 1 copy',
      'Plate map 1 copy 2',
    ]);
  });

  it('leaves a lone untitled map as it is, and copies a typed title the same way', () => {
    const plateMaps: PlateMap[] = [newPlateMap(), { ...newPlateMap(), title: 'P1' }];
    addPlateMapCopy(plateMaps, structuredClone(plateMaps[0]));
    addPlateMapCopy(plateMaps, structuredClone(plateMaps[1]));
    expect(titles(plateMaps)).toEqual(['', 'P1', 'Plate map copy', 'P1 copy']);
  });
});

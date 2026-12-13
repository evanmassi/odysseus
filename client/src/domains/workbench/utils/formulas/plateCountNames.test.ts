import { produce } from 'immer';

import { linkPlateNames } from '../materials/renameFollowing';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { calculateBoard } from './boardCalculation';
import { collectBoardNames } from './boardNames';

import type { MaterialItem, PlateMap, Protocol, PlateLine } from '@odysseus/shared-schemas';

const drugX = {
  id: 'x',
  group: 'chem',
  type: 'Small molecule',
  name: 'Drug X',
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
} as unknown as MaterialItem;

const plateMap = (id: string, drugWells: string[], role: PlateLine['role'] = 'auto') =>
  plateMapWith({
    id,
    title: id,
    plates: [{ id: `${id}p`, labware: '96', name: '' }],
    otherLabware: [],
    lines: [
      {
        id: 'l',
        name: '',
        role,
        values: [
          { id: 'v', text: 'Drug X' },
          { id: 'w', text: 'Drug Y' },
        ],
      },
    ],
    samples: {
      ...Object.fromEntries(drugWells.map(well => [`${id}p:${well}`, { l: { valueId: 'v' } }])),
      [`${id}p:H12`]: { l: { valueId: 'w' } },
    },
    stain: {},
    stainedIn: {},
  });

const boardOf = (plateMaps: PlateMap[]) =>
  calculateBoard(
    collectBoardNames(
      produce(
        {
          pages: [{ id: 'page', name: 'Setup', steps: [] }],
          materials: { items: [drugX], customGroups: [] },
          values: { rows: [], items: [] },
          calculations: { items: [] },
          series: {},
          plateMaps,
          flowCytometryPanels: [],
          notes: [],
          cards: [],
        } as unknown as Protocol,
        draft => {
          linkPlateNames(draft);
          keepRecognizedTerms(draft);
        }
      )
    )
  );

describe('counts on several plate maps', () => {
  const board = boardOf([plateMap('P1', ['A1', 'A2', 'A3']), plateMap('P2', ['A1', 'A2'])]);

  it('names each plate’s counts for its plate', () => {
    expect(board.names.get('drug x wells on p1')).toMatchObject({ count: 3 });
    expect(board.names.get('drug x wells on p2')).toMatchObject({ count: 2 });
    expect(board.names.get('wells used on p2')).toMatchObject({ count: 3 });
    expect(board.takenNameIds.size).toBe(0);
  });

  it('keeps the plain names for the totals across plates, and the math reads the totals', () => {
    expect(board.names.get('drug x wells')).toMatchObject({ id: 'x:wells', count: 5 });
    expect(board.names.get('wells used')).toMatchObject({ id: 'plates:used:well', count: 7 });
    expect(board.names.get('96-well plates')).toMatchObject({ count: 2 });
    expect(board.kinds.byKind.get('x|wells|well')?.id).toBe('x:wells');
  });
});

describe('counts on one plate map', () => {
  it('keep their plain names, the plate’s count being the total', () => {
    const board = boardOf([plateMap('P1', ['A1', 'A2', 'A3'])]);
    expect(board.names.get('drug x wells')).toMatchObject({ id: 'P1:v', count: 3 });
    expect(board.names.get('wells used')).toMatchObject({ id: 'P1:used', count: 4 });
    expect(board.names.has('drug x wells on p1')).toBe(false);
  });

  it('count every well holding a name that sits on two lines', () => {
    const twoLines = plateMapWith({
      ...plateMap('P1', []),
      lines: ['responder', 'stimulator'].map(id => ({
        id,
        name: id,
        role: 'auto',
        values: [
          { id: `${id}-x`, text: 'Drug X' },
          { id: `${id}-y`, text: 'Drug Y' },
        ],
      })),
      samples: {
        'P1p:A1': {
          responder: { valueId: 'responder-x' },
          stimulator: { valueId: 'stimulator-y' },
        },
        'P1p:A2': {
          responder: { valueId: 'responder-y' },
          stimulator: { valueId: 'stimulator-x' },
        },
        'P1p:A3': {
          responder: { valueId: 'responder-x' },
          stimulator: { valueId: 'stimulator-y' },
        },
      },
    });
    const board = boardOf([twoLines]);
    expect(board.names.get('drug x wells')).toMatchObject({ count: 3 });
    expect(board.names.get('drug y wells')).toMatchObject({ count: 3 });
  });
});

describe('counts on several plate maps whatever a line shows as', () => {
  it('names each plate’s count for a band line too', () => {
    const board = boardOf([
      plateMap('P1', ['A1', 'A2', 'A3'], 'band'),
      plateMap('P2', ['A1', 'A2'], 'band'),
    ]);
    expect(board.names.get('drug x wells on p1')).toMatchObject({ count: 3 });
    expect(board.names.get('drug x wells on p2')).toMatchObject({ count: 2 });
    expect(board.names.get('drug x wells')).toMatchObject({ count: 5 });
  });
});

describe('totals across plate maps of different labware', () => {
  const tubeMap = plateMapWith({
    ...plateMap('T', []),
    plates: [],
    otherLabware: [{ id: 'tubes', labware: 'facs', count: 4 }],
    samples: {
      'tubes#0:1': { l: { valueId: 'v' } },
      'tubes#1:1': { l: { valueId: 'w' } },
    },
  });
  const board = boardOf([plateMap('P1', ['A1', 'A2', 'A3']), tubeMap]);

  it('keeps wells and tubes apart', () => {
    expect(board.names.get('wells used')).toMatchObject({ id: 'plates:used:well', count: 4 });
    expect(board.names.get('tubes used')).toMatchObject({ id: 'plates:used:tube', count: 2 });
  });

  it('totals a painted label that is not in Materials under its plain name', () => {
    const plates = boardOf([plateMap('P1', ['A1']), plateMap('P2', ['A1'])]);
    expect(plates.names.get('drug y wells')).toMatchObject({ id: 'painted:w', count: 2 });
    expect(board.names.get('drug y wells')).toMatchObject({ count: 1 });
    expect(board.names.get('drug y tubes')).toMatchObject({ count: 1 });
  });
});

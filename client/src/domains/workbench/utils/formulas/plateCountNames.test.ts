import { produce } from 'immer';

import { linkPlateNames } from '../materials/renameFollowing';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { calculateBoard } from './boardCalculation';
import { collectBoardNames } from './boardNames';

import type { MaterialItem, PlateMap, Protocol } from '@odysseus/shared-schemas';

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

const plateMap = (id: string, drugWells: string[], role = 'auto') =>
  ({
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
    counts: {},
    amountNames: {},
    stain: {},
    stainedIn: {},
  }) as unknown as PlateMap;

const boardOf = (plateMaps: PlateMap[]) =>
  calculateBoard(
    collectBoardNames(
      produce(
        {
          pages: [{ id: 'page', name: 'Setup', steps: [] }],
          materials: { items: [drugX], customGroups: [] },
          values: { rows: [], items: [] },
          calculations: { items: [], materialSections: [] },
          series: {},
          plateMaps,
          flowCytometryPanels: [],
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
    expect(board.names.get('wells used')).toMatchObject({ id: 'plates:used', count: 7 });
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

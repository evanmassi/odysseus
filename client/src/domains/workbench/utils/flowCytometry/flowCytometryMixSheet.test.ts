import { produce } from 'immer';

import { calculateBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { EMPTY_LAB_MEMORY } from '../materials/labMemory';
import { materialFromGuess } from '../materials/materialItems';
import { stainedSampleCounts } from '../plateMap/stainSide';
import { readStepReadings } from '../steps/stepReadings';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { mixSheet, stainingMixLines } from './flowCytometryMixSheet';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const reagent = (group: string, type: string, name: string, amount: string, unit: string) => {
  const item = materialFromGuess(
    { group, type, name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  Object.assign(item.values, { amount });
  Object.assign(item.units, { amount: unit });
  item.shownFields.push('amount');
  return item;
};

const cd3 = reagent('ab', 'Antibody', 'CD3 BV421', '100', '1:N');
const cd4 = reagent('ab', 'Antibody', 'CD4 FITC', '200', '1:N');
const stainBuffer = reagent('media', 'Buffer', 'Stain buffer', '', 'µL');
const brilliant = reagent('media', 'Buffer', 'Brilliant buffer', '50', 'µL');

function protocolWith(
  items: MaterialItem[],
  plus: Protocol['flowCytometryPanels'][number]['stains'][number]['plus'] = []
): Protocol {
  return produce(
    {
      pages: [{ id: 'page', name: 'Flow', steps: [] }],
      fluors: [],
      diluent: '',
      materials: { items, customGroups: [] },
      values: {
        items: [{ id: 'volume', name: 'Staining vol./well', value: '50', unit: 'µL' }],
        rows: [],
      },
      calculations: { items: [] },
      series: {},
      plateMaps: [
        {
          id: 'plate',
          title: '',
          plates: [{ id: 'p1', labware: '96', name: '' }],
          otherLabware: [],
          lines: [],
          samples: {},
          seriesDirections: {},
          stain: { 'p1:A1': 'full', 'p1:A2': 'full', 'p1:A3': 'twin' },
          stainedIn: {},
          control: {},
        },
      ],
      flowCytometryPanels: [
        {
          id: 'panel',
          title: 'Flow cytometry',
          buffer: stainBuffer.id,
          markers: [
            { id: 'cd3', materialId: cd3.id, detectorId: 'VL1', staining: 'Surface' },
            { id: 'cd4', materialId: cd4.id, detectorId: 'BL1', staining: 'Surface' },
          ],
          stains: [
            { id: 'full', name: 'Full stain', markerIds: ['cd3', 'cd4'], plus },
            { id: 'twin', name: 'Twin', markerIds: ['cd3', 'cd4'], plus },
          ],
        },
      ],
      cards: [],
    } as unknown as Protocol,
    keepRecognizedTerms
  );
}

const sheetOf = (protocol: Protocol, panel = protocol.flowCytometryPanels[0]) =>
  mixSheet({
    protocol,
    panel,
    board: calculateBoard(collectBoardNames(protocol)),
    materials: new Map(protocol.materials.items.map(item => [item.id, item])),
    samples: stainedSampleCounts(protocol.plateMaps),
    looks: new Map(),
  });

describe('mixSheet', () => {
  it('lists a mix under its first stain, made up in the panel’s buffer, and points the others at it', () => {
    const [full, twin] = sheetOf(protocolWith([cd3, cd4, stainBuffer]));
    expect(full.mixes).toMatchObject([
      {
        kind: 'mix',
        step: 'Surface',
        alsoFor: ['Twin'],
        bufferId: stainBuffer.id,
        wells: '3 wells',
        perWell: '50 µL/well',
        make: { text: '150 µL' },
        buffer: { kind: 'add', perWell: { text: '49.3 µL/well' } },
      },
    ]);
    expect(twin.mixes).toMatchObject([
      { kind: 'shared', step: 'Surface', sharedWith: 'Full stain' },
    ]);
  });

  it('shows a second panel its antibodies’ vol./well, and why its same-named mix has no numbers', () => {
    const onePanel = protocolWith([cd3, cd4, stainBuffer]);
    const [first] = onePanel.flowCytometryPanels;
    const twoPanels = produce(onePanel, draft => {
      draft.flowCytometryPanels.push({
        ...first,
        id: 'second',
        markers: first.markers.map(row => ({ ...row, id: `${row.id}-second` })),
        stains: first.stains.map(stain => ({
          ...stain,
          markerIds: stain.markerIds.map(id => `${id}-second`),
        })),
      });
    });
    const clash = {
      problem:
        'Another mix is also named Full stain Surface mix; rename a stain to tell them apart',
    };
    const [full] = sheetOf(twoPanels, twoPanels.flowCytometryPanels[1]);
    expect(full.mixes[0]).toMatchObject({
      kind: 'mix',
      make: clash,
      items: [
        { perWell: { text: '0.5 µL/well' }, toPull: clash },
        { perWell: { text: '0.25 µL/well' }, toPull: clash },
      ],
      buffer: { kind: 'add', perWell: clash, toPull: clash },
    });
  });

  it('says how far over the fixed amounts go when they don’t fit', () => {
    const plus = [{ id: 'bv', materialId: brilliant.id, staining: 'Surface' }];
    const [full] = sheetOf(protocolWith([cd3, cd4, stainBuffer, brilliant], plus));
    expect(full.mixes[0]).toMatchObject({ kind: 'mix', buffer: { kind: 'over', by: '0.75 µL' } });
  });

  it('shows a staining volume that is a calculation by its answer', () => {
    const calculated = (plus: Protocol['flowCytometryPanels'][number]['stains'][number]['plus']) =>
      produce(protocolWith([cd3, cd4, stainBuffer, brilliant], plus), draft => {
        draft.values.items = [];
        draft.calculations.items.push({
          id: 'volume',
          name: 'Staining vol./well',
          formula: '25 µL × 2',
          unit: 'µL',
        });
        keepRecognizedTerms(draft);
      });
    const [full] = sheetOf(calculated([]));
    expect(full.mixes[0]).toMatchObject({
      kind: 'mix',
      perWell: '50 µL/well',
      make: { text: '150 µL' },
    });
    const [over] = sheetOf(
      calculated([{ id: 'bv', materialId: brilliant.id, staining: 'Surface' }])
    );
    expect(over.mixes[0]).toMatchObject({ perWell: '50 µL/well', buffer: { kind: 'over' } });
  });
});

describe('staining mixes outside Flow cytometry', () => {
  const protocol = protocolWith([cd3, cd4, stainBuffer]);
  const board = calculateBoard(collectBoardNames(protocol));

  it('lists each mix on one line for Materials', () => {
    expect(stainingMixLines(protocol, board)).toEqual([
      {
        panelId: 'panel',
        key: expect.any(String),
        name: 'Full stain Surface mix',
        bufferName: 'Stain buffer',
        wells: '3 wells',
        make: { text: '150 µL' },
      },
    ]);
  });

  it('says a buffer is set aside while the kit it came in is', () => {
    const inKit = produce(protocol, draft => {
      const kit = { ...draft.materials.items[0], id: 'kit', name: 'Staining kit' };
      draft.materials.items.push({ ...kit, group: 'kits', type: 'Assay kit', isSetAside: true });
      for (const item of draft.materials.items) if (item.id === stainBuffer.id) item.kitId = 'kit';
    });
    const lines = stainingMixLines(inKit, calculateBoard(collectBoardNames(inKit)));
    expect(lines.map(line => line.bufferName)).toEqual(['Stain buffer, set aside in Materials']);
  });

  it('says when a mix on another panel already has its name', () => {
    const twoPanels = produce(protocol, draft => {
      draft.flowCytometryPanels.push({ ...draft.flowCytometryPanels[0], id: 'second' });
    });
    const lines = stainingMixLines(twoPanels, calculateBoard(collectBoardNames(twoPanels)));
    expect(lines.map(line => line.make)).toEqual([
      { text: '150 µL' },
      {
        problem:
          'Another mix is also named Full stain Surface mix; rename a stain to tell them apart',
      },
    ]);
  });

  it('puts each mix on the board, so a step naming it is not offered as a new material', () => {
    expect(board.names.get('full stain surface mix')).toMatchObject({
      kind: 'item',
      groupTitle: 'Staining mixes',
    });
    const withStep = produce(protocol, draft => {
      draft.pages[0].steps.push({
        id: 'step',
        kind: 'step',
        level: 1,
        text: 'Resuspend in Full stain Surface mix.',
        isMeanwhile: false,
      });
      draft.pages[0].steps.push({
        id: 'dose',
        kind: 'step',
        level: 1,
        text: 'Add 50 µL of Full stain Surface mix per well.',
        isMeanwhile: false,
      });
    });
    const readings = readStepReadings(withStep, calculateBoard(collectBoardNames(withStep)));
    expect(readings.materials.map(reading => reading.name)).toEqual([]);
    expect(readings.values).toEqual([]);
  });
});

import { produce } from 'immer';

import { calculateBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { materialFromGuess } from '../materials/materialItems';
import { EMPTY_LAB_MEMORY } from '../materials/materialMemory';
import { stainedSampleCounts } from '../plateMap/stainSide';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { mixSheet } from './flowCytometryMixSheet';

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
      calculations: { items: [], materialSections: [] },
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
          amountNames: {},
          stain: { 'p1:A1': 'full', 'p1:A2': 'full', 'p1:A3': 'twin' },
          stainedIn: {},
        },
      ],
      flowCytometryPanels: [
        {
          id: 'panel',
          title: 'Flow panel',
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

const sheetOf = (protocol: Protocol) =>
  mixSheet({
    protocol,
    panel: protocol.flowCytometryPanels[0],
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
        perWell: '50 µL',
        make: { text: '150 µL' },
        buffer: { kind: 'add', perWell: { text: '49.3 µL' } },
      },
    ]);
    expect(twin.mixes).toMatchObject([
      { kind: 'shared', step: 'Surface', sharedWith: 'Full stain' },
    ]);
  });

  it('says how far over the fixed amounts go when they don’t fit', () => {
    const plus = [{ id: 'bv', materialId: brilliant.id, staining: 'Surface' }];
    const [full] = sheetOf(protocolWith([cd3, cd4, stainBuffer, brilliant], plus));
    expect(full.mixes[0]).toMatchObject({ kind: 'mix', buffer: { kind: 'over', by: '0.75 µL' } });
  });
});

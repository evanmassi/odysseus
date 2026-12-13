import { BUILT_IN_CATALOG } from '../fluors/fluorCatalog';
import { EMPTY_LAB_MEMORY } from '../materials/labMemory';
import { materialFromGuess } from '../materials/materialItems';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';

import { BUILT_IN_CYTOMETERS } from './cytometerCatalog';
import {
  dilutionFactor,
  firstOpenDetector,
  newMarkerMaterial,
  panelLayout,
  markerCandidates,
  panelStainings,
  reagentStaining,
  removeFlowCytometryPanel,
  dosedRows,
  secondaryCandidates,
} from './flowCytometryPanel';

import type { FlowCytometryPanel, MaterialItem } from '@odysseus/shared-schemas';

const material = (type: string, name: string, values: Record<string, string> = {}) => {
  const item = materialFromGuess(
    { group: 'ab', type, name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  Object.assign(item.values, values);
  return item;
};

const [IQUE, A8] = BUILT_IN_CYTOMETERS;
const NOTHING_KNOWN = { knownTypes: new Map(), fluors: [] };

const panel = (
  rows: Array<[MaterialItem, string, string?]>,
  cytometer = IQUE
): FlowCytometryPanel => ({
  id: 'panel',
  title: 'Flow cytometry',
  cytometer: cytometer,
  markers: rows.map(([item, detectorId, stain = 'Surface'], index) => ({
    id: `row${index}`,
    materialId: item.id,
    detectorId,
    staining: stain,
    dilution: '200',
  })),
  stains: [],
});

const cd4 = material('Antibody', 'CD4 BV421', {
  target: 'CD4',
  conjugate: 'BV421',
  clone: 'RPA-T4',
});
const cd8 = material('Antibody', 'CD8 Pacific Blue', { target: 'CD8', conjugate: 'Pacific Blue' });
const zombie = material('Dye', 'Zombie NIR', { target: 'Live/Dead' });
const fcBlock = material('Fc block', 'Human TruStain FcX');

describe('panelLayout', () => {
  it('puts every detector of the cytometer under its laser, with its markers', () => {
    const layout = panelLayout(panel([[cd4, 'VL1']]), [cd4], BUILT_IN_CATALOG);
    expect(layout.lasers.map(laser => laser.name)).toEqual(['Violet', 'Blue', 'Red']);
    expect(layout.lasers[0].slots).toHaveLength(6);
    const [marker] = layout.lasers[0].slots[0].markers;
    expect(marker).toMatchObject({ markerName: 'CD4', fluor: 'BV421', clone: 'RPA-T4' });
    expect(layout.detectorConflictCount).toBe(0);
  });

  it('flags two markers in one detector, naming the other one on each', () => {
    const layout = panelLayout(
      panel([
        [cd4, 'VL1'],
        [cd8, 'VL1'],
      ]),
      [cd4, cd8],
      BUILT_IN_CATALOG
    );
    const [first, second] = layout.lasers[0].slots[0].markers;
    expect(layout.detectorConflictCount).toBe(1);
    expect(first.sharesDetectorWith).toEqual(['Pacific Blue']);
    expect(second.sharesDetectorWith).toEqual(['BV421']);
  });

  it('reads a dye with no conjugate field by its own name', () => {
    const [marker] = panelLayout(panel([[zombie, 'R5']], A8), [zombie], BUILT_IN_CATALOG).lasers[4]
      .slots[4].markers;
    expect(marker).toMatchObject({ markerName: 'Live/Dead', fluor: 'Zombie NIR' });
    expect(marker.isFluorEditable).toBe(false);
  });

  it('warns on a fluor no laser excites without counting it as better on another detector', () => {
    const buv = material('Antibody', 'CD4 BUV395', { target: 'CD4', conjugate: 'BUV395' });
    const layout = panelLayout(panel([[buv, 'VL1']]), [buv], BUILT_IN_CATALOG);
    expect(layout.lasers[0].slots[0].markers[0].misplacement?.text).toBe(
      'No laser on the Sartorius iQue excites BUV395'
    );
    expect(layout.misplacedCount).toBe(0);
  });

  it('keeps markers whose detector the cytometer lacks, to be placed again', () => {
    const layout = panelLayout(panel([[cd4, 'VL1']], A8), [cd4], BUILT_IN_CATALOG);
    expect(layout.unplaced.map(marker => marker.markerName)).toEqual(['CD4']);
  });
});

describe('the A8 description', () => {
  it('has the 78 spectral detectors of the UV-V-B-YG-R setup on one band grid', () => {
    expect(A8.lasers.map(laser => laser.detectors.length)).toEqual([22, 20, 16, 12, 8]);
    expect(A8.lasers.map(laser => laser.detectors[0].filter)).toEqual([
      '375/20',
      '420/20',
      '501/16',
      '574/16',
      '655/20',
    ]);
    expect(A8.lasers[4].detectors.at(-1)).toMatchObject({ id: 'R8', filter: '844/34' });
  });
});

describe('markerCandidates', () => {
  it('offers markers from Materials not yet on the panel, leaving out Fc block and beads', () => {
    const offered = markerCandidates(panel([[cd4, 'VL1']]), [cd4, cd8, zombie, fcBlock]);
    expect(offered.map(item => item.name)).toEqual(['CD8 Pacific Blue', 'Zombie NIR']);
  });

  it('leaves out antibodies with no fluor, like a therapeutic drug or a purified vial', () => {
    const drug = material('Antibody', 'Pembrolizumab');
    const purified = material('Antibody', 'CD3 purified OKT3', { target: 'CD3', clone: 'OKT3' });
    const offered = markerCandidates(panel([]), [drug, purified, cd8]);
    expect(offered.map(item => item.name)).toEqual(['CD8 Pacific Blue']);
  });
});

describe('panelStainings', () => {
  it('lists the five steps in protocol order, keeping a spelling in use, then any other step in use', () => {
    const card = panel([
      [cd4, 'VL1', 'Tetramer'],
      [cd8, 'VL2', 'surface'],
    ]);
    expect(panelStainings(card)).toEqual([
      'Viability',
      'Fc block',
      'surface',
      'Secondary',
      'Intracellular',
      'Tetramer',
    ]);
  });

  it('lists a step only an added reagent goes in', () => {
    const plus = [{ id: 'fc', materialId: 'fc-block', staining: 'Tetramer' }];
    const card = { ...panel([]), stains: [{ id: 'full', name: '', markerIds: [], plus }] };
    expect(panelStainings(card)).toContain('Tetramer');
  });
});

describe('reagentStaining', () => {
  const purified = material('Antibody', 'CD28 purified');

  it('starts a reagent in the step its type is for, in the panel’s spelling', () => {
    const viabilityDye = material('Dye', 'Zombie NIR', { target: 'Viability' });
    const card = panel([[cd4, 'VL1', 'FC Block']]);
    expect(reagentStaining(card, [], fcBlock, 'Surface')).toBe('FC Block');
    expect(reagentStaining(card, [], viabilityDye, undefined)).toBe('Viability');
  });

  it('starts any other reagent in the stain’s own step, or else Surface', () => {
    const card = panel([[cd4, 'VL1', 'Tetramer']]);
    expect(reagentStaining(card, [], purified, 'Tetramer')).toBe('Tetramer');
    expect(reagentStaining(card, [], purified, undefined)).toBe('Surface');
  });

  it('starts a reagent added again in the step it is added to, not twice in its usual one', () => {
    const plus = [{ id: 'fc', materialId: fcBlock.id, staining: 'Fc block' }];
    expect(reagentStaining(panel([]), plus, fcBlock, 'Surface')).toBe('Surface');
  });
});

describe('dilutionFactor', () => {
  it('keeps N whether typed as 1:N or N', () => {
    expect(dilutionFactor('1:200')).toBe('200');
    expect(dilutionFactor(' 1 : 50')).toBe('50');
    expect(dilutionFactor('2000')).toBe('2000');
  });
});

describe('firstOpenDetector', () => {
  it('picks the laser’s first free detector', () => {
    const red = panelLayout(panel([[cd4, 'R1']], A8), [cd4], BUILT_IN_CATALOG).lasers[4];
    expect(firstOpenDetector(red)).toBe('R2');
  });
});

describe('newMarkerMaterial', () => {
  it('reads a typed marker the way Materials does', () => {
    const item = newMarkerMaterial('IFN-gamma APC 4S.B3', NOTHING_KNOWN, EMPTY_LAB_MEMORY);
    expect(item).toMatchObject({ group: 'ab', type: 'Antibody', name: 'IFN-γ APC' });
    expect(item.values).toMatchObject({ conjugate: 'APC', clone: '4S.B3' });
    expect(newMarkerMaterial('Zombie NIR', NOTHING_KNOWN, EMPTY_LAB_MEMORY).type).toBe('Dye');
  });

  it('files anything it cannot place as an antibody', () => {
    expect(newMarkerMaterial('Mystery reagent 7', NOTHING_KNOWN, EMPTY_LAB_MEMORY)).toMatchObject({
      group: 'ab',
      type: 'Antibody',
    });
  });
});

describe('removeFlowCytometryPanel', () => {
  it('removes the panel, closes its cards and takes its stains off the plates', () => {
    const stained = {
      ...panel([]),
      stains: [{ id: 'full', name: 'Full', markerIds: [], plus: [] }],
    };
    const other = {
      ...panel([]),
      id: 'other',
      stains: [{ id: 'fmo', name: 'FMO', markerIds: [], plus: [] }],
    };
    const frame = { page: 'page', x: 0, y: 0, w: 12, h: 10, isCollapsed: false };
    const plateMap = plateMapWith({ stain: { 'p:A1': 'full', 'p:A2': 'fmo' } });
    const draft = {
      flowCytometryPanels: [stained, other],
      plateMaps: [plateMap],
      cards: [
        { ...frame, id: 'a', type: 'flowCytometryPanel' as const, shows: 'panel' },
        { ...frame, id: 'b', type: 'flowCytometryPanel' as const, shows: 'other' },
      ],
    };
    removeFlowCytometryPanel(draft, 'panel');
    expect(draft.flowCytometryPanels).toEqual([other]);
    expect(draft.cards.map(card => card.id)).toEqual(['b']);
    expect(plateMap.stain).toEqual({ 'p:A2': 'fmo' });
  });
});

describe('a marker detected through a secondary', () => {
  const cd19 = material('Antibody', 'CD19-Fc-Biotin', { target: 'CD19', conjugate: 'Biotin' });
  const saPe = material('Secondary reagent', 'SA-PE', { conjugate: 'PE' });
  const withSecondary = (): FlowCytometryPanel => {
    const flowCytometryPanel = panel([[cd19, '']]);
    flowCytometryPanel.markers[0].secondary = { materialId: saPe.id, staining: 'Secondary' };
    return flowCytometryPanel;
  };

  it('reads its fluor from the secondary and keeps its own marker name', () => {
    const [marker] = panelLayout(withSecondary(), [cd19, saPe], BUILT_IN_CATALOG).unplaced;
    expect(marker.fluor).toBe('PE');
    expect(marker.markerName).toBe('CD19');
    expect(marker.isFluorEditable).toBe(false);
    expect(marker.secondary?.material).toBe(saPe);
    expect(marker.secondary?.staining).toBe('Secondary');
  });

  it('offers only secondaries from Materials', () => {
    expect(secondaryCandidates([cd4, cd19, saPe])).toEqual([saPe]);
  });

  it('doses the secondary as its own reagent in its own staining, stained with its primary', () => {
    expect(
      dosedRows(withSecondary()).map(row => [row.materialId, row.staining, row.stainedWith])
    ).toEqual([
      [cd19.id, 'Surface', 'row0'],
      [saPe.id, 'Secondary', 'row0'],
    ]);
    expect(panelStainings(withSecondary())).toContain('Secondary');
  });
});

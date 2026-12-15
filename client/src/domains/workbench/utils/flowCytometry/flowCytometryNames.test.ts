import { produce } from 'immer';

import { useWorkbenchStore } from '../../stores/workbenchStore';
import { calculateBoard, nameKey } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { EMPTY_LAB_MEMORY } from '../materials/labMemory';
import { materialFromGuess } from '../materials/materialItems';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { stainAmountId } from './flowCytometryNames';
import { dosedRows, type DosedRow } from './flowCytometryPanel';

import type {
  FlowCytometryPanel,
  PlateMap,
  Protocol,
  ProtocolCard,
  ProtocolValues,
} from '@odysseus/shared-schemas';

const antibody = (name: string, values: Record<string, string>, units: Record<string, string>) => {
  const item = materialFromGuess(
    { group: 'ab', type: 'Antibody', name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  Object.assign(item.values, values);
  Object.assign(item.units, units);
  item.shownFields.push(...Object.keys(values));
  return item;
};

const cd3 = antibody('CD3 BV421', { amount: '100' }, { amount: '1:N' });
const cd4 = antibody('CD4 FITC', { amount: '200' }, { amount: '1:N' });

const placement = { page: 'page', x: 0, y: 0, w: 12, h: 10, isCollapsed: false };

const panel: FlowCytometryPanel = {
  id: 'panel',
  title: 'Flow cytometry',
  markers: [
    { id: 'cd3', materialId: cd3.id, detectorId: 'VL1', staining: 'Surface' },
    { id: 'cd4', materialId: cd4.id, detectorId: 'BL1', staining: 'Surface' },
  ],
  stains: [
    { id: 'full', name: 'Full stain', markerIds: ['cd3', 'cd4'], plus: [] },
    { id: 'fmo', name: 'FMO CD3', markerIds: ['cd4'], plus: [] },
  ],
};

const plateMap: PlateMap = {
  id: 'plate',
  title: '',
  plates: [{ id: 'p1', labware: '96', name: '' }],
  otherLabware: [],
  lines: [],
  samples: {},
  seriesDirections: {},
  stain: { 'p1:A1': 'full', 'p1:A2': 'full', 'p1:A3': 'fmo' },
  stainedIn: {},
  control: {},
};

const panelCard: ProtocolCard = {
  ...placement,
  id: 'panel-card',
  type: 'flowCytometryPanel',
  shows: 'panel',
};

const plateCard: ProtocolCard = {
  ...placement,
  id: 'plate-card',
  type: 'plateMap',
  shows: 'plate',
  side: 'stain',
  activeTabId: '',
  showsReplicatesAsOne: true,
};

const protocol = (
  data: Partial<Pick<Protocol, 'values' | 'calculations'>> = {},
  items = [cd3, cd4],
  panelCards: ProtocolCard[] = [panelCard]
): Protocol =>
  produce<Protocol>(
    {
      title: 'Panel',
      descriptor: '',
      purpose: '',
      runNumber: '',
      runOn: { from: '', to: '' },
      pages: [{ id: 'page', name: 'Flow', steps: [] }],
      fluors: [],
      diluent: '',
      materials: { items, customGroups: [] },
      values: data.values ?? { items: [], rows: [] },
      calculations: data.calculations ?? { items: [] },
      series: {},
      plateMaps: [plateMap],
      controls: [],
      flowCytometryPanels: [panel],
      notes: [],
      cards: [
        {
          ...placement,
          id: 'materials',
          type: 'materials',
          title: 'Materials',
          foldedGroups: [],
          isSetAsideOpen: false,
        },
        ...panelCards,
        plateCard,
      ],
      keptBoth: [],
      ignoredSuggestions: [],
    },
    keepRecognizedTerms
  );

const answer = (board: ReturnType<typeof calculateBoard>, name: string) => {
  const entry = board.names.get(nameKey(name));
  const result = entry && board.results.get(entry.id);
  return result?.status === 'ok' ? result.output.text : result?.status;
};

describe('flow cytometry names', () => {
  it('reads each marker’s dil. from Materials and gives each mix its wells', () => {
    const board = calculateBoard(collectBoardNames(protocol()));
    expect(board.names.get(nameKey('CD3 BV421 dil.'))).toMatchObject({
      kind: 'value',
      value: '100',
      unit: '1:N',
    });
    expect(board.names.get(nameKey('Full stain Surface mix wells'))).toMatchObject({
      kind: 'count',
      count: 2,
    });
    expect(board.names.get(nameKey('Full stain Surface mix to make'))).toMatchObject({
      problem: 'Needs a Staining vol./well',
    });
  });

  it('points its go-to at the panel, whether or not a card shows it', () => {
    const wells = (cards: ProtocolCard[]) =>
      calculateBoard(collectBoardNames(protocol({}, [cd3, cd4], cards))).names.get(
        nameKey('Full stain Surface mix wells')
      );
    const shown = { type: 'flowCytometryPanel', shows: 'panel' };
    for (const cards of [[panelCard], []]) {
      expect(wells(cards)).toMatchObject({
        id: 'panel:surface|cd3|cd4:wells',
        count: 2,
        origin: shown,
        workedOut: { settings: shown },
      });
    }
  });

  it('leaves a name that is already the scientist’s own to them', () => {
    const calculations = {
      items: [{ id: 'mine', name: 'Full stain Surface mix to make', formula: '2', unit: '' }],
    };
    const board = calculateBoard(collectBoardNames(protocol({ calculations })));
    expect(board.names.get(nameKey('Full stain Surface mix to make'))?.id).toBe('mine');
    expect(board.takenNameIds.size).toBe(0);
  });

  it('works out each marker’s vol./well from its staining’s mix volume', () => {
    const values: ProtocolValues = {
      items: [{ id: 'volume', name: 'Surface stain volume', value: '50', unit: 'µL' }],
      rows: [],
    };
    expect(
      answer(calculateBoard(collectBoardNames(protocol({ values }))), 'CD3 BV421 vol./well')
    ).toBe('0.5 µL');
    const mixVolume: ProtocolValues = {
      ...values,
      items: [{ id: 'volume', name: 'Surface mix vol./well', value: '50', unit: 'µL' }],
    };
    expect(
      answer(
        calculateBoard(collectBoardNames(protocol({ values: mixVolume }))),
        'CD3 BV421 vol./well'
      )
    ).toBe('0.5 µL');
    const missing = calculateBoard(collectBoardNames(protocol()));
    const entry = missing.names.get(nameKey('CD3 BV421 vol./well'));
    expect(entry && missing.results.get(entry.id)).toMatchObject({
      status: 'error',
      message: 'Needs a Staining vol./well',
    });
  });

  it('gives a stain in wells and tubes each container’s vol. from its own mix volume', () => {
    const inBoth = (items: Array<{ id: string; name: string; value: string; unit: string }>) => {
      const base = protocol({ values: { items, rows: [] } });
      return {
        ...base,
        plateMaps: [
          {
            ...plateMap,
            otherLabware: [{ id: 't', labware: 'facs' as const, count: 2 }],
            stain: { 'p1:A1': 'full', 'p1:A2': 'full', 't#1:1': 'full', 't#2:1': 'full' },
          },
        ],
      } as Protocol;
    };
    const board = calculateBoard(
      collectBoardNames(
        inBoth([
          { id: 'w', name: 'Surface mix vol./well', value: '50', unit: 'µL' },
          { id: 't', name: 'Surface mix vol./tube', value: '100', unit: 'µL' },
        ])
      )
    );
    expect(answer(board, 'CD3 BV421 vol./well')).toBe('0.5 µL');
    expect(answer(board, 'CD3 BV421 vol./tube')).toBe('1 µL');
    expect(board.names.get(nameKey('Full stain Surface mix wells'))).toMatchObject({
      count: 2,
    });
    expect(board.names.get(nameKey('Full stain Surface mix tubes'))).toMatchObject({
      count: 2,
    });
    const missing = calculateBoard(
      collectBoardNames(
        inBoth([{ id: 'w', name: 'Surface mix vol./well', value: '50', unit: 'µL' }])
      )
    );
    const entry = missing.names.get(nameKey('CD3 BV421 vol./tube'));
    expect(entry && missing.results.get(entry.id)).toMatchObject({
      status: 'error',
      message: 'Needs a Staining vol./tube',
    });
  });

  const surfaceVolume = {
    values: {
      items: [{ id: 'volume', name: 'Surface mix vol./well', value: '50', unit: 'µL' }],
      rows: [],
    },
  };

  it('takes a per-test volume as the vol./well and tops the mix up with buffer', () => {
    const perTest = antibody('CD4 FITC', { amount: '5' }, { amount: 'µL' });
    perTest.id = cd4.id;
    const board = calculateBoard(collectBoardNames(protocol(surfaceVolume, [cd3, perTest])));
    expect(answer(board, 'CD4 FITC vol./well')).toBe('5 µL');
    expect(answer(board, 'Full stain Surface mix buffer vol./well')).toBe('44.5 µL');
  });

  it('works a final conc. back through the stock conc.', () => {
    const atConc = antibody(
      'CD3 BV421',
      { amount: '0.5', 'stock-concentration': '500' },
      { amount: 'µg/mL', 'stock-concentration': 'µg/mL' }
    );
    atConc.id = cd3.id;
    const board = calculateBoard(collectBoardNames(protocol(surfaceVolume, [atConc, cd4])));
    expect(answer(board, 'CD3 BV421 vol./well')).toBe('0.05 µL');
    expect(answer(board, 'FMO CD3 Surface mix buffer vol./well')).toBe('49.8 µL');
    expect(answer(board, 'Full stain Surface mix buffer vol./well')).toBe('49.7 µL');
    const noStock = antibody('CD3 BV421', { amount: '0.5' }, { amount: 'µg/mL' });
    noStock.id = cd3.id;
    const missing = calculateBoard(collectBoardNames(protocol(surfaceVolume, [noStock, cd4])));
    expect(missing.names.get(nameKey('CD3 BV421 vol./well'))).toMatchObject({
      problem: "Needs CD3 BV421's stock conc. in Materials",
    });
  });

  it('waits for every antibody before giving a mix its buffer', () => {
    const blank = antibody('CD4 FITC', {}, {});
    blank.id = cd4.id;
    const board = calculateBoard(collectBoardNames(protocol(surfaceVolume, [cd3, blank])));
    expect(board.names.get(nameKey('Full stain Surface mix buffer to pull'))).toMatchObject({
      problem: 'CD4 FITC needs a dil.: set it here or in Materials',
    });
    expect(answer(board, 'FMO CD3 Surface mix buffer to pull')).toBe('error');
    expect(answer(board, 'Full stain Surface mix CD3 BV421 to pull')).toBe('1 µL');
  });
});

describe('mix totals', () => {
  const withExtra = {
    values: {
      items: [
        { id: 'volume', name: 'Staining vol./well', value: '50', unit: 'µL' },
        { id: 'extra', name: 'Extra (dead vol.)', value: '10', unit: '%' },
      ],
      rows: [],
    },
  };

  it('makes enough for every well plus extra, and says how much of each to pull', () => {
    const board = calculateBoard(collectBoardNames(protocol(withExtra)));
    expect(answer(board, 'Full stain Surface mix to make')).toBe('110 µL');
    expect(answer(board, 'Full stain Surface mix CD3 BV421 to pull')).toBe('1.1 µL');
    expect(answer(board, 'Full stain Surface mix CD4 FITC to pull')).toBe('0.55 µL');
    expect(answer(board, 'Full stain Surface mix buffer to pull')).toBe('108 µL');
    expect(answer(board, 'FMO CD3 Surface mix to make')).toBe('55 µL');
  });

  it('works out a reagent added to a stain like an antibody', () => {
    const fcBlock = materialFromGuess(
      { group: 'ab', type: 'Fc block', name: 'Fc block', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    Object.assign(fcBlock.values, { amount: '5' });
    fcBlock.shownFields.push('amount');
    const withFcBlock = produce(protocol(withExtra, [cd3, cd4, fcBlock]), draft => {
      draft.flowCytometryPanels[0].stains[0].plus.push({
        id: 'fc',
        materialId: fcBlock.id,
        staining: 'Surface',
      });
    });
    const board = calculateBoard(collectBoardNames(withFcBlock));
    expect(answer(board, 'Full stain Surface Fc block vol./well')).toBe('5 µL');
    expect(answer(board, 'Full stain Surface mix Fc block to pull')).toBe('11 µL');
    expect(answer(board, 'Full stain Surface mix buffer vol./well')).toBe('44.3 µL');
  });

  it('gives a step holding only a reagent its own staining volume', () => {
    const zombie = materialFromGuess(
      { group: 'ab', type: 'Dye', name: 'Zombie NIR', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    Object.assign(zombie.values, { amount: '1000' });
    Object.assign(zombie.units, { amount: '1:N' });
    zombie.shownFields.push('amount');
    const volumes = {
      values: {
        items: [
          { id: 'volume', name: 'Staining vol./well', value: '50', unit: 'µL' },
          { id: 'viability', name: 'Viability Staining vol./well', value: '100', unit: 'µL' },
        ],
        rows: [],
      },
    };
    const withViability = produce(protocol(volumes, [cd3, cd4, zombie]), draft => {
      draft.flowCytometryPanels[0].stains[0].plus.push({
        id: 'zombie',
        materialId: zombie.id,
        staining: 'Viability',
      });
      keepRecognizedTerms(draft);
    });
    const board = calculateBoard(collectBoardNames(withViability));
    expect(answer(board, 'Full stain Viability mix to make')).toBe('200 µL');
    expect(answer(board, 'Full stain Viability Zombie NIR vol./well')).toBe('0.1 µL');
  });
});

describe('an added reagent’s own amount', () => {
  it('doses each use by its own amount, a dilution of the staining volume or a volume per test', () => {
    const buffer = materialFromGuess(
      { group: 'media', type: 'Buffer', name: 'BV buffer', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    const values = {
      values: {
        items: [{ id: 'volume', name: 'Staining vol./well', value: '50', unit: 'µL' }],
        rows: [],
      },
    };
    const withBuffer = produce(protocol(values, [cd3, cd4, buffer]), draft => {
      const [full, fmo] = draft.flowCytometryPanels[0].stains;
      full.plus.push({
        id: 'half',
        materialId: buffer.id,
        staining: 'Surface',
        amount: '2',
        unit: '1:N',
      });
      fmo.plus.push({
        id: 'fixed',
        materialId: buffer.id,
        staining: 'Surface',
        amount: '10',
        unit: 'µL',
      });
    });
    const board = calculateBoard(collectBoardNames(withBuffer));
    expect(answer(board, 'Full stain Surface BV buffer vol./well')).toBe('25 µL');
    expect(answer(board, 'FMO CD3 Surface BV buffer vol./well')).toBe('10 µL');
    expect(answer(board, 'Full stain Surface mix buffer vol./well')).toBe('24.2 µL');
  });

  it('asks for an amount when a unit is picked without one, not falling back to Materials', () => {
    const fcBlock = materialFromGuess(
      { group: 'ab', type: 'Fc block', name: 'Fc block', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    Object.assign(fcBlock.values, { amount: '5' });
    fcBlock.shownFields.push('amount');
    const values = {
      values: {
        items: [{ id: 'volume', name: 'Staining vol./well', value: '50', unit: 'µL' }],
        rows: [],
      },
    };
    const withUnitOnly = produce(protocol(values, [cd3, cd4, fcBlock]), draft => {
      draft.flowCytometryPanels[0].stains[0].plus.push({
        id: 'fc',
        materialId: fcBlock.id,
        staining: 'Surface',
        unit: '1:N',
      });
    });
    const board = calculateBoard(collectBoardNames(withUnitOnly));
    expect(board.names.get(nameKey('Full stain Surface Fc block vol./well'))).toMatchObject({
      problem: 'Needs an amount',
    });
    expect(board.names.get(nameKey('Full stain Surface mix Fc block to pull'))).toMatchObject({
      problem: 'Fc block needs an amount',
    });
  });
});

describe('names of a stain, step and reagent that repeat each other', () => {
  type Stains = FlowCytometryPanel['stains'];
  const fcBlock = materialFromGuess(
    { group: 'ab', type: 'Fc block', name: 'Fc block', values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  const own = (id: string, staining: string, amount: string, materialId = fcBlock.id) => ({
    id,
    materialId,
    staining,
    amount,
    unit: 'µL',
  });
  const volume = { id: 'volume', name: 'Staining vol./well', value: '50', unit: 'µL' };
  const stained = (stains: Stains, values: ProtocolValues['items'] = []) =>
    produce(protocol({ values: { items: [volume, ...values], rows: [] } }), draft => {
      draft.materials.items.push(fcBlock);
      draft.flowCytometryPanels[0].stains = stains;
      draft.plateMaps[0].stain = Object.fromEntries(
        stains.map((stain, at) => [`p1:A${at + 1}`, stain.id])
      );
      keepRecognizedTerms(draft);
    });
  const boardOf = (opened: Protocol) => calculateBoard(collectBoardNames(opened));
  const flowNames = (opened: Protocol) =>
    collectBoardNames(opened)
      .filter(entry => entry.origin?.type === 'flowCytometryPanel')
      .map(entry => entry.name);
  const named = (name: string, markerIds: string[], plus: Stains[number]['plus']) => ({
    id: name,
    name,
    markerIds,
    plus,
  });

  it('says a stain named after its step once, in every name', () => {
    const opened = stained([named('Fc block', [], [own('fc', 'Fc block', '5')])]);
    expect(flowNames(opened)).toEqual([
      'Fc block amount',
      'Fc block mix wells',
      'Fc block mix to make',
      'Fc block mix',
      'Fc block to pull',
      'Fc block mix buffer vol./well',
      'Fc block mix buffer to pull',
      'CD3 BV421 vol./well',
      'CD4 FITC vol./well',
      'Fc block vol./well',
    ]);
    const board = boardOf(opened);
    expect(answer(board, 'Fc block vol./well')).toBe('5 µL');
    expect(answer(board, 'Fc block to pull')).toBe('5 µL');
    expect(answer(board, 'Fc block mix buffer to pull')).toBe('45 µL');
  });

  it('says a reagent named like its step once', () => {
    const board = boardOf(stained([named('Full stain', ['cd3'], [own('fc', 'Fc block', '5')])]));
    expect(answer(board, 'Full stain Fc block vol./well')).toBe('5 µL');
    expect(answer(board, 'Full stain Fc block to pull')).toBe('5 µL');
    expect(answer(board, 'Full stain Fc block mix to make')).toBe('50 µL');
    expect(answer(board, 'Full stain Surface mix CD3 BV421 to pull')).toBe('0.5 µL');
  });

  it('says a step once when the stain’s name mentions it', () => {
    const names = flowNames(stained([named('Surface stain', ['cd3'], [])]));
    expect(names).toContain('Surface stain mix to make');
    expect(names).toContain('Surface stain mix CD3 BV421 to pull');
  });

  it.each([
    ['Full stain', 'Full stain Surface mix buffer to add', '40 µL'],
    ['Master mix', 'Master mix Surface buffer to add', '40 µL'],
  ])(
    'still works out the buffer of %s when a reagent in it is named Buffer',
    (stain, bufferName, amount) => {
      const reagent = { ...fcBlock, id: 'reagent', name: 'Buffer' };
      const opened = produce(
        stained([named(stain, ['cd3'], [own('b', 'Surface', '9.5', reagent.id)])]),
        draft => {
          draft.materials.items.push(reagent);
        }
      );
      const board = boardOf(opened);
      const names = flowNames(opened).map(nameKey);
      expect(answer(board, bufferName)).toBe(amount);
      expect(answer(board, `${bufferName} vol./well`)).toBe(amount);
      expect(answer(board, `${stain} Surface Buffer vol./well`)).toBe('9.5 µL');
      expect(answer(board, bufferName.replace('buffer to add', 'Buffer to pull'))).toBe('9.5 µL');
      expect(new Set(names).size).toBe(names.length);
    }
  );

  it('spells names out in full where shorter ones would be the same', () => {
    const bothSteps = stained([named('Fc block + Surface', ['cd3'], [own('fc', 'Fc block', '5')])]);
    expect(flowNames(bothSteps)).toEqual(
      expect.arrayContaining([
        'Fc block + Surface Surface mix to make',
        'Fc block + Surface Fc block mix to make',
      ])
    );
    const bothMarkers = stained([named('CD3 BV421 + CD4 FITC', ['cd3', 'cd4'], [])]);
    expect(flowNames(bothMarkers)).toEqual(
      expect.arrayContaining([
        'CD3 BV421 + CD4 FITC Surface mix CD3 BV421 to pull',
        'CD3 BV421 + CD4 FITC Surface mix CD4 FITC to pull',
      ])
    );
    for (const opened of [bothSteps, bothMarkers]) {
      const names = flowNames(opened).map(nameKey);
      expect(new Set(names).size).toBe(names.length);
      expect([...boardOf(opened).results.values()].map(result => result.status)).not.toContain(
        'error'
      );
    }
  });

  it('leaves your own name to you and still doses by the stain’s own amount', () => {
    const opened = stained(
      [named('Fc block', [], [own('fc', 'Fc block', '5')])],
      [{ id: 'mine', name: 'Fc block amount', value: '9', unit: 'µL' }]
    );
    const board = boardOf(opened);
    expect(board.names.get(nameKey('Fc block amount'))?.id).toBe('mine');
    expect(answer(board, 'Fc block vol./well')).toBe('5 µL');
  });

  it('renames what a step and a formula quote by the old, repeating name', () => {
    const opened = produce(
      stained([named('Fc block', [], [own('fc', 'Fc block', '5')])]),
      draft => {
        draft.pages[0].steps.push({
          id: 'step',
          kind: 'step',
          level: 1,
          text: 'Add {Fc block Fc block Fc block vol./well|fc:amount}.',
          isMeanwhile: false,
        });
        draft.calculations.items.push({
          id: 'double',
          name: 'Double',
          formula: '{Fc block Fc block Fc block amount|fc:own-amount} × 2',
          unit: 'auto',
        });
      }
    );
    const { openProtocol, updateProtocol } = useWorkbenchStore.getState();
    const quotes = () => {
      const saved = useWorkbenchStore.getState().protocol;
      return [saved.pages[0].steps[0].text, saved.calculations.items[0].formula];
    };
    openProtocol(opened, 'old.json');
    expect(quotes()).toEqual([
      'Add {Fc block vol./well|fc:amount}.',
      '{Fc block amount|fc:own-amount} × 2',
    ]);
    updateProtocol(draft => {
      draft.flowCytometryPanels[0].stains[0].name = 'Full stain';
    });
    expect(quotes()).toEqual([
      'Add {Full stain Fc block vol./well|fc:amount}.',
      '{Full stain Fc block amount|fc:own-amount} × 2',
    ]);
  });
});

describe('a secondary in flow cytometry', () => {
  it('takes its vol./well from its own staining’s mix, in the stains with its primary', () => {
    const cd19 = antibody('CD19-Fc-Biotin', { amount: '50' }, { amount: '1:N' });
    const saPe = antibody('SA-PE', { amount: '200' }, { amount: '1:N' });
    const withSecondary = produce(
      protocol(
        {
          values: {
            items: [
              { id: 'surface', name: 'Surface mix vol./well', value: '50', unit: 'µL' },
              { id: 'second', name: 'Secondary mix vol./well', value: '100', unit: 'µL' },
            ],
            rows: [],
          },
        },
        [cd3, cd4, cd19, saPe]
      ),
      draft => {
        const [flowCytometryPanel] = draft.flowCytometryPanels;
        flowCytometryPanel.markers.push({
          id: 'cd19',
          materialId: cd19.id,
          detectorId: 'YL1',
          staining: 'Surface',
          secondary: { materialId: saPe.id, staining: 'Secondary' },
        });
        flowCytometryPanel.stains[0].markerIds.push('cd19');
        keepRecognizedTerms(draft);
      }
    );
    const board = calculateBoard(collectBoardNames(withSecondary));
    expect(answer(board, 'SA-PE vol./well')).toBe('0.5 µL');
    expect(board.names.has(nameKey('Full stain Secondary mix wells'))).toBe(true);
    expect(board.names.has(nameKey('FMO CD3 Secondary mix wells'))).toBe(false);
  });

  it('puts a secondary shared by two primaries in their mix once', () => {
    const cd19 = antibody('CD19-Fc-Biotin', { amount: '50' }, { amount: '1:N' });
    const cd20 = antibody('CD20-Biotin', { amount: '50' }, { amount: '1:N' });
    const saPe = antibody('SA-PE', { amount: '200' }, { amount: '1:N' });
    const shared = produce(
      protocol(
        {
          values: {
            items: [
              { id: 'surface', name: 'Surface mix vol./well', value: '50', unit: 'µL' },
              { id: 'second', name: 'Secondary mix vol./well', value: '100', unit: 'µL' },
            ],
            rows: [],
          },
        },
        [cd3, cd4, cd19, cd20, saPe]
      ),
      draft => {
        const [flowCytometryPanel] = draft.flowCytometryPanels;
        for (const [id, primary] of [
          ['cd19', cd19],
          ['cd20', cd20],
        ] as const) {
          flowCytometryPanel.markers.push({
            id,
            materialId: primary.id,
            detectorId: 'YL1',
            staining: 'Surface',
            secondary: { materialId: saPe.id, staining: 'Secondary' },
          });
          flowCytometryPanel.stains[0].markerIds.push(id);
        }
        keepRecognizedTerms(draft);
      }
    );
    const board = calculateBoard(collectBoardNames(shared));
    expect(answer(board, 'Full stain Secondary mix SA-PE to pull')).toBe('1 µL');
    expect(answer(board, 'Full stain Secondary mix buffer vol./well')).toBe('99.5 µL');
    expect(answer(board, 'Full stain Secondary mix buffer to pull')).toBe('199 µL');
  });
});

describe('an antibody on more than one panel', () => {
  const volume = {
    values: {
      items: [{ id: 'volume', name: 'Staining vol./well', value: '50', unit: 'µL' }],
      rows: [],
    },
  };
  const amountOf = (board: ReturnType<typeof calculateBoard>, row: DosedRow) => {
    const result = board.results.get(stainAmountId(row, 'well'));
    return result?.status === 'ok' ? result.output.text : result?.status;
  };
  const withSecondPanel = (staining: string) =>
    produce(protocol(volume), draft => {
      draft.flowCytometryPanels.push({
        id: 'second',
        title: 'B cells',
        markers: [{ id: 'cd3-b', materialId: cd3.id, detectorId: 'VL1', staining }],
        stains: [{ id: 'all', name: 'All', markerIds: ['cd3-b'], plus: [] }],
      });
      keepRecognizedTerms(draft);
    });
  const firstRows = (protocolWithPanels: Protocol) =>
    protocolWithPanels.flowCytometryPanels.map(each => dosedRows(each)[0]);

  it('gives the same antibody at the same step one vol./well on every panel', () => {
    const twoPanels = withSecondPanel('Surface');
    const board = calculateBoard(collectBoardNames(twoPanels));
    const [first, second] = firstRows(twoPanels);
    expect(amountOf(board, first)).toBe('0.5 µL');
    expect(amountOf(board, second)).toBe('0.5 µL');
  });

  it('names the step when the same antibody is stained at two steps', () => {
    const twoSteps = withSecondPanel('Intracellular');
    const board = calculateBoard(collectBoardNames(twoSteps));
    expect(answer(board, 'Surface CD3 BV421 vol./well')).toBe('0.5 µL');
    expect(answer(board, 'Intracellular CD3 BV421 vol./well')).toBe('0.5 µL');
    const [first, second] = firstRows(twoSteps);
    expect(amountOf(board, first)).toBe('0.5 µL');
    expect(amountOf(board, second)).toBe('0.5 µL');
  });
});

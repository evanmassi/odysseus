import { produce } from 'immer';

import { calculateBoard, calculationAnswerText, nameKey } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { materialFromGuess } from '../materials/materialItems';
import { EMPTY_LAB_MEMORY } from '../materials/materialMemory';
import { keepRecognizedTerms } from '../terms/savedTerms';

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
  amountNames: {},
  stain: { 'p1:A1': 'full', 'p1:A2': 'full', 'p1:A3': 'fmo' },
  stainedIn: {},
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
  activeTab: 0,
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
      calculations: data.calculations ?? { items: [], materialSections: [] },
      series: {},
      plateMaps: [plateMap],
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
  return result?.status === 'ok' ? calculationAnswerText(result) : result?.status;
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
      materialSections: [],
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
});

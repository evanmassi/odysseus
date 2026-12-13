import { normalizePlateMap } from '@odysseus/shared-schemas';
import { produce } from 'immer';

import { showPlateMap } from '../utils/cards/createCard';
import { dilutionRuns } from '../utils/dilutions/dilutionRuns';
import { nameKey } from '../utils/formulas/boardCalculation';
import { referenceParts } from '../utils/formulas/nameReferences';
import { linkReferences } from '../utils/formulas/referenceLinks';
import { startInstances } from '../utils/materials/materialInstances';
import { newPlateMap, removePlateMap } from '../utils/plateMap/plateMapEdits';
import { removeSeriesEverywhere } from '../utils/plateMap/seriesEdits';
import { setWellsInstance, setWellsText } from '../utils/plateMap/wellEdits';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';
import { readProtocolFile, writeProtocolFile } from '../utils/protocolFile/protocolFile';
import { plateValueRows, removePlateRow } from '../utils/values/plateValueRows';
import { moveValueToRow } from '../utils/values/valueEdits';

import { selectIsDirty, useWorkbenchStore } from './workbenchStore';

import type { MaterialItem, PlateMap, Protocol } from '@odysseus/shared-schemas';

function boardWith(): Protocol {
  const protocol = blankProtocol();
  const [setup] = protocol.pages;
  setup.steps = [
    { id: 's1', kind: 'step', level: 1, text: 'Add {Per well} to each well', isMeanwhile: false },
  ];
  protocol.values.items = [{ id: 'v1', name: 'Per well', value: '100', unit: 'µL' }];
  protocol.calculations.items = [
    { id: 'f1', name: 'Total', formula: 'Per well * 96', unit: 'auto' },
  ];
  protocol.materials.items = [
    {
      id: 'm1',
      group: 'chem',
      type: 'Drug or inhibitor',
      name: 'Drug',
      shownFields: ['stock-concentration'],
      values: { 'stock-concentration': '10' },
      units: { 'stock-concentration': 'mM' },
      customFields: [],
      fieldLabels: {},
      isSetAside: false,
      recipe: [],
    },
  ];
  return protocol;
}

const { getState } = useWorkbenchStore;

const calculationItems = () => getState().protocol.calculations.items;

const placementOn = (draft: Protocol) => ({ page: draft.pages[0].id, x: 0, y: 0, w: 6, h: 6 });

beforeEach(() => getState().openProtocol(boardWith(), 'test.json'));

describe('workbenchStore', () => {
  it('opens a document clean and calculated', () => {
    expect(selectIsDirty(getState())).toBe(false);
    const result = getState().board.results.get('f1');
    expect(result).toMatchObject({ status: 'ok', output: { text: '9.6 mL' } });
  });

  it('carries a value rename into formulas and step references', () => {
    getState().updateProtocol(draft => {
      draft.values.items[0] = { ...draft.values.items[0], name: 'Volume per well' };
    });
    expect(calculationItems()[0].formula).toBe('{Volume per well|v1} * 96');
    expect(getState().protocol.pages[0].steps[0].text).toBe(
      'Add {Volume per well|v1} to each well'
    );
    expect(getState().board.results.get('f1')).toMatchObject({ status: 'ok' });
    expect(selectIsDirty(getState())).toBe(true);
  });

  it('carries a value moved onto a material’s row into formulas and step references', () => {
    getState().updateProtocol(draft =>
      moveValueToRow(draft, 'v1', { kind: 'material', materialId: 'm1' })
    );
    expect(getState().protocol.values.items).toMatchObject([{ id: 'v1', name: 'Per well' }]);
    expect(calculationItems()[0].formula).toBe('{Drug per well|v1} * 96');
    expect(getState().protocol.pages[0].steps[0].text).toBe('Add {Drug per well|v1} to each well');
    expect(getState().board.results.get('f1')).toMatchObject({ status: 'ok' });
  });

  it('carries a material rename into the names built from it', () => {
    getState().updateProtocol(draft => {
      draft.calculations.items.push({
        id: 'f2',
        name: 'Top',
        materialId: 'm1',
        formula: 'Drug stock conc. / 1000',
        unit: 'auto',
      });
    });
    getState().updateProtocol(draft => {
      draft.materials.items[0].name = 'Compound';
    });
    expect(getState().board.ids.get('f2')?.name).toBe('Compound top');
    expect(calculationItems()[1]).toMatchObject({
      name: 'Top',
      materialName: 'Compound',
      formula: '{Compound stock conc.|m1:stock-concentration} / 1000',
    });
  });

  it('ignores an edit that changes nothing', () => {
    getState().updateProtocol(() => undefined);
    expect(selectIsDirty(getState())).toBe(false);
  });

  it('moves to the first page when the shown page is deleted', () => {
    const second = { id: 'second', name: 'Page 2', steps: [] };
    getState().updateProtocol(draft => {
      draft.pages.push(second);
    });
    getState().showPage(second.id);
    getState().updateProtocol(draft => {
      draft.pages = draft.pages.filter(page => page.id !== second.id);
    });
    expect(getState().activePageId).toBe(getState().protocol.pages[0].id);
  });

  it('starts a new protocol on one page, Page 1, holding the starting cards', () => {
    const { pages, cards } = getState().protocol;
    expect(pages.map(page => page.name)).toEqual(['Page 1']);
    expect(cards.every(card => card.page === pages[0].id)).toBe(true);
  });

  it('is clean again after saving', () => {
    getState().updateProtocol(draft => {
      draft.title = 'Changed';
    });
    getState().markSaved('renamed.json');
    expect(selectIsDirty(getState())).toBe(false);
    expect(getState().fileName).toBe('renamed.json');
  });

  describe('plate edits', () => {
    const addPlate = (cells: Record<string, Record<string, object>>) =>
      getState().updateProtocol(draft => {
        const plateMap = {
          ...newPlateMap(),
          lines: [
            { id: 'l', name: '', role: 'auto' as const, values: [{ id: 'd', text: 'Drug' }] },
          ],
          samples: cells,
        };
        draft.plateMaps.push(plateMap);
        showPlateMap(draft, plateMap.id, placementOn(draft), 'assay');
      });

    it('removes a typed value once the plate provides the same name', () => {
      getState().updateProtocol(draft => {
        draft.values.items.push({ id: 'v2', name: 'Drug final conc.', value: '5', unit: 'µM' });
      });
      addPlate({ 'p:A1': { l: { valueId: 'd', amount: '5', unit: 'µM' } } });
      expect(getState().protocol.values.items.map(item => item.id)).toEqual(['v1']);
    });
  });

  describe('renaming a donor', () => {
    beforeEach(() =>
      getState().updateProtocol(draft => {
        const pbmc = {
          ...draft.materials.items[0],
          id: 'pbmc',
          group: 'bio',
          type: 'Primary cells',
          name: 'PBMC',
          shownFields: [],
          values: {},
          units: {},
        };
        startInstances(pbmc, [], []);
        pbmc.instances?.rows.push({
          id: 'donor-1',
          name: 'Donor 1',
          values: { 'live-cell-conc': '2000000' },
          units: {},
        });
        draft.materials.items.push(pbmc);
        const cells = { valueId: 'd1', amount: '100000', unit: 'cells' };
        const plateMap = {
          ...newPlateMap(),
          plates: [{ id: 'p1', labware: '96' as const, name: '' }],
          lines: [
            { id: 'l', name: '', role: 'band' as const, values: [{ id: 'd1', text: 'Donor 1' }] },
          ],
          samples: { 'p1:A1': { l: cells }, 'p1:A2': { l: cells } },
        };
        draft.plateMaps.push(plateMap);
        showPlateMap(draft, plateMap.id, placementOn(draft), 'assay');
      })
    );

    const renameInstance = (name: string) =>
      getState().updateProtocol(draft => {
        const instance = draft.materials.items.find(item => item.id === 'pbmc')?.instances?.rows[0];
        if (instance) instance.name = name;
      });

    it('carries the rename into a formula that uses its cell math', () => {
      getState().updateProtocol(draft => {
        draft.calculations.items.push({
          id: 'f2',
          name: 'Spare cells',
          formula: 'Donor 1 total needed * 2',
          unit: 'auto',
        });
      });
      expect(getState().board.results.get('f2')).toMatchObject({ status: 'ok' });
      const [before] = referenceParts(calculationItems()[1].formula);
      renameInstance('D1');
      const [after] = referenceParts(calculationItems()[1].formula);
      expect(after).toEqual({ ...before, name: 'D1 total needed' });
      expect(getState().board.results.get('f2')).toMatchObject({ status: 'ok' });
    });
  });
});

describe('formulas and steps point at the number', () => {
  const formulaOf = (id: string) => calculationItems().find(item => item.id === id)?.formula;
  const stepText = () => getState().protocol.pages[0].steps[0].text;
  const resultOf = (id: string) => getState().board.results.get(id);
  const addValue = (id: string, name: string, value = '50') =>
    getState().updateProtocol(draft => {
      draft.values.items.push({ id, name, value, unit: 'µL' });
    });
  const removeValue = (id: string) =>
    getState().updateProtocol(draft => {
      draft.values.items = draft.values.items.filter(item => item.id !== id);
    });

  it('links a name typed before its number exists once the number appears', () => {
    getState().updateProtocol(draft => {
      draft.calculations.items.push({
        id: 'f3',
        name: 'Twice',
        formula: 'Spare * 2',
        unit: 'auto',
      });
    });
    expect(resultOf('f3')).toMatchObject({ status: 'error', missingName: 'Spare' });
    addValue('v2', 'Spare', '5');
    expect(formulaOf('f3')).toBe('{Spare|v2} * 2');
    expect(resultOf('f3')).toMatchObject({ status: 'ok' });
  });

  it('says a removed number was removed, and undo brings it back', () => {
    removeValue('v1');
    expect(formulaOf('f1')).toBe('{Per well|v1} * 96');
    expect(resultOf('f1')).toMatchObject({
      status: 'error',
      message: 'Per well was removed',
      missingName: 'Per well',
    });
    getState().undo();
    expect(resultOf('f1')).toMatchObject({ status: 'ok', output: { text: '9.6 mL' } });
  });

  it('links again to a new number given exactly the removed name', () => {
    removeValue('v1');
    addValue('v9', 'Per well');
    expect(formulaOf('f1')).toBe('{Per well|v9} * 96');
    expect(stepText()).toBe('Add {Per well|v9} to each well');
    expect(resultOf('f1')).toMatchObject({ status: 'ok', output: { text: '4.8 mL' } });
  });

  it('never moves a reference onto another number that takes its old name', () => {
    getState().updateProtocol(draft => {
      draft.values.items[0] = { ...draft.values.items[0], name: 'Volume' };
    });
    addValue('v2', 'Per well');
    expect(formulaOf('f1')).toBe('{Volume|v1} * 96');
    expect(stepText()).toBe('Add {Volume|v1} to each well');
  });

  it('keeps the last name of a number whose name is cleared, so the file still opens', () => {
    const quote = { kind: 'reference' as const, name: 'Per well', id: 'v1' };
    getState().updateProtocol(draft => {
      draft.notes.push({ id: 'n1', title: '', body: [{ kind: 'paragraph', runs: [quote] }] });
    });
    getState().updateProtocol(draft => {
      draft.values.items[0] = { ...draft.values.items[0], name: '' };
    });
    const reopened = readProtocolFile(writeProtocolFile(getState().protocol));
    expect(reopened.notes[0].body[0].runs).toEqual([quote]);
    expect(reopened.pages[0].steps[0].text).toBe('Add {Per well|v1} to each well');
    expect(reopened.calculations.items[0].formula).toBe('{Per well|v1} * 96');
  });

  it('takes step text holding a % after a | in braces, and the file still opens', () => {
    getState().updateProtocol(draft => {
      draft.pages[0].steps[0].text = 'Wash in {PBS | 2% FBS}';
    });
    expect(referenceParts(stepText())).toEqual([
      { kind: 'text', text: 'Wash in ' },
      { kind: 'reference', name: 'PBS', id: ' 2% FBS' },
    ]);
    getState().openProtocol(readProtocolFile(writeProtocolFile(getState().protocol)), 'test.json');
    expect(referenceParts(stepText())[1]).toMatchObject({ id: ' 2% FBS' });
  });

  it('keeps the diluent on its material through a rename', () => {
    getState().updateProtocol(draft => {
      draft.diluent = 'Drug';
    });
    expect(getState().protocol.diluent).toBe('{Drug|m1}');
    getState().updateProtocol(draft => {
      draft.materials.items[0].name = 'Compound';
    });
    expect(getState().protocol.diluent).toBe('{Compound|m1}');
  });

  it('keeps the full name of a calculation whose material was removed', () => {
    getState().updateProtocol(draft => {
      draft.calculations.items.push({
        id: 'f2',
        name: 'Top',
        materialId: 'm1',
        formula: '1 mM',
        unit: 'auto',
      });
    });
    getState().updateProtocol(draft => {
      draft.materials.items = [];
    });
    expect(getState().board.ids.get('f2')?.name).toBe('Drug top');
  });

  it('settles after a change, so linking again changes nothing', () => {
    getState().updateProtocol(draft => {
      draft.calculations.items.push({
        id: 'f2',
        name: 'Top',
        materialId: 'gone',
        formula: '1',
        unit: 'auto',
      });
      draft.values.rows.push({ id: 'r1', materialId: 'gone' });
    });
    const { protocol, board } = getState();
    expect(produce(protocol, draft => linkReferences(draft, board))).toBe(protocol);
  });
});

describe('undo and redo', () => {
  const titleNow = () => getState().protocol.title;
  const retitle = (title: string) =>
    getState().updateProtocol(draft => {
      draft.title = title;
    });

  beforeEach(() => {
    vi.useFakeTimers();
    getState().openProtocol(blankProtocol(), 'plate.json');
  });
  afterEach(() => vi.useRealTimers());

  it('steps back and forward, joining edits that come close together', () => {
    retitle('A');
    vi.advanceTimersByTime(2000);
    retitle('AB');
    vi.advanceTimersByTime(200);
    retitle('ABC');
    getState().undo();
    expect(titleNow()).toBe('A');
    getState().undo();
    expect(titleNow()).toBe(blankProtocol().title);
    getState().redo();
    getState().redo();
    expect(titleNow()).toBe('ABC');
  });

  it('is clean again back at the save, and a new edit after an undo is unsaved', () => {
    retitle('Saved');
    getState().markSaved('plate.json');
    vi.advanceTimersByTime(2000);
    retitle('Later');
    getState().undo();
    expect(selectIsDirty(getState())).toBe(false);
    getState().undo();
    vi.advanceTimersByTime(2000);
    retitle('Other');
    expect(selectIsDirty(getState())).toBe(true);
    expect(getState().future).toHaveLength(0);
  });

  it('keeps the saved state as its own undo step when typing goes on right after saving', () => {
    retitle('Saved');
    getState().markSaved('plate.json');
    retitle('Saved, then more');
    getState().undo();
    expect(titleNow()).toBe('Saved');
    expect(selectIsDirty(getState())).toBe(false);
  });

  it('starts over when a file opens', () => {
    retitle('A');
    getState().openProtocol(blankProtocol(), 'other.json');
    getState().undo();
    expect(getState().past).toHaveLength(0);
    expect(titleNow()).toBe(blankProtocol().title);
  });
});

describe('a plate name linked to a donor or a prep', () => {
  const withList = (id: string, name: string, type: string, rows: string[][]): MaterialItem => ({
    id,
    group: 'bio',
    type,
    name,
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
    instances: {
      label: 'Preps',
      shownFields: [],
      customFields: [],
      rows: rows.map(([rowId, rowName]) => ({ id: rowId, name: rowName, values: {}, units: {} })),
    },
  });
  const plateWith = (paint: (plateMap: PlateMap) => void): PlateMap => {
    const plateMap: PlateMap = {
      ...newPlateMap(),
      id: 'map',
      plates: [{ id: 'p1', labware: '96', name: '' }],
      lines: [{ id: 'line', name: '', role: 'band', values: [] }],
    };
    paint(plateMap);
    return plateMap;
  };
  const open = (items: MaterialItem[], plateMap: PlateMap) => {
    const protocol = blankProtocol();
    protocol.materials.items.push(...items);
    protocol.plateMaps.push(plateMap);
    getState().openProtocol(protocol, 'test.json');
  };
  const plateValues = () =>
    getState().protocol.plateMaps[0].lines[0].values.map(value => [
      value.text,
      (value.links ?? []).flatMap(link => link.instanceId ?? []),
    ]);
  const editMaterial = (id: string, change: (item: MaterialItem) => void) =>
    getState().updateProtocol(draft => {
      const item = draft.materials.items.find(candidate => candidate.id === id);
      if (item) change(item);
    });

  describe('two vectors that each have a "Prep 1"', () => {
    const vectors = () => [
      withList('gfp', 'Lenti-GFP', 'Virus or vector', [['gfp-prep', 'Prep 1']]),
      withList('cherry', 'Lenti-mCherry', 'Virus or vector', [['cherry-prep', 'Prep 1']]),
    ];
    const picked = [
      ['Lenti-mCherry Prep 1', ['cherry-prep']],
      ['Lenti-GFP Prep 1', ['gfp-prep']],
    ];

    beforeEach(() =>
      open(
        vectors(),
        plateWith(plateMap => {
          setWellsInstance(
            plateMap,
            ['p1:A1', 'p1:A2'],
            'line',
            { materialId: 'cherry', instanceId: 'cherry-prep', name: 'Prep 1' },
            'Lenti-mCherry Prep 1'
          );
          setWellsInstance(
            plateMap,
            ['p1:B1'],
            'line',
            { materialId: 'gfp', instanceId: 'gfp-prep', name: 'Prep 1' },
            'Lenti-GFP Prep 1'
          );
        })
      )
    );

    it('keeps a pick on its own prep while its material is set aside, and after it comes back', () => {
      expect(plateValues()).toEqual(picked);
      editMaterial('cherry', item => {
        item.isSetAside = true;
      });
      expect(plateValues()[0]).toEqual(['Lenti-mCherry Prep 1', ['cherry-prep']]);
      editMaterial('cherry', item => {
        item.isSetAside = false;
      });
      expect(plateValues()).toEqual(picked);
    });

    it('never moves a pick to the other prep when its own material is removed and put back', () => {
      const cherry = getState().protocol.materials.items[1];
      getState().updateProtocol(draft => {
        draft.materials.items.splice(1, 1);
      });
      expect(plateValues()[0][1]).not.toContain('gfp-prep');
      getState().updateProtocol(draft => {
        draft.materials.items.splice(1, 0, cherry);
      });
      expect(plateValues()).toEqual(picked);
    });

    it('never moves a pick to the other prep when its own prep is removed', () => {
      editMaterial('cherry', item => {
        if (item.instances) item.instances.rows = [];
      });
      expect(plateValues()[0]).toEqual(['Lenti-mCherry Prep 1', ['cherry-prep']]);
      expect(plateValues()[1]).toEqual(['Lenti-GFP Prep 1', ['gfp-prep']]);
    });

    it('links a typed prep name only to the prep of the vector it names', () => {
      open(
        vectors(),
        plateWith(plateMap => setWellsText(plateMap, ['p1:A1'], 'line', 'Lenti-mCherry Prep 1'))
      );
      expect(plateValues()).toEqual([['Lenti-mCherry Prep 1', ['cherry-prep']]]);
    });
  });

  it('keeps a donor on the plate while its name is cleared and retyped', () => {
    open(
      [withList('pbmc', 'PBMC', 'Primary cells', [['d1', 'D2044']])],
      plateWith(plateMap => setWellsText(plateMap, ['p1:A1', 'p1:A2'], 'line', 'D2044'))
    );
    const renameDonor = (name: string) =>
      editMaterial('pbmc', item => {
        if (item.instances) item.instances.rows[0].name = name;
      });
    expect(plateValues()).toEqual([['D2044', ['d1']]]);
    renameDonor('');
    expect(plateValues()).toEqual([['D2044', ['d1']]]);
    renameDonor('D2045');
    expect(plateValues()).toEqual([['D2045', ['d1']]]);
  });
});

describe('a well emptied by any edit', () => {
  beforeEach(() =>
    getState().openProtocol(
      produce(blankProtocol(), draft => {
        draft.series['s'] = { top: '10', unit: 'µM', dilutionFactor: '3', materialId: 'm' };
        draft.plateMaps.push({
          ...newPlateMap(),
          id: 'map',
          plates: [{ id: 'p', labware: '96', name: '' }],
          lines: [
            {
              id: 'drug',
              name: '',
              role: 'auto',
              values: [
                { id: 'x', text: 'Drug X' },
                { id: 'y', text: 'Drug Y' },
              ],
            },
          ],
          samples: {
            'p:A1': { drug: { valueId: 'x' } },
            'p:A2': { drug: { valueId: 'y', seriesId: 's', seriesPoint: 0 } },
            'p:B1': { drug: { valueId: 'x' } },
            'p:B2': { drug: { valueId: 'y' } },
          },
          stain: { 'p:A1': 'full', 'p:A2': 'fmo', 'p:C1': 'full' },
          stainedIn: { 'p:B1': 'p:C1' },
        });
      }),
      'stained.json'
    )
  );

  const plate = () => getState().protocol.plateMaps[0];

  it('loses its stain when its last line is cleared in the well editor', () => {
    getState().updateProtocol(draft => {
      setWellsText(draft.plateMaps[0], ['p:A1'], 'drug', '');
      normalizePlateMap(draft.plateMaps[0]);
    });
    expect(plate().stain).toEqual({ 'p:A2': 'fmo', 'p:C1': 'full' });
  });

  it('loses its stain when Dilutions removes its series', () => {
    getState().updateProtocol(draft => removeSeriesEverywhere(draft, ['s']));
    expect(plate().stain).toEqual({ 'p:A1': 'full', 'p:C1': 'full' });
  });

  it('loses the stain it was moved into when Values removes its name', () => {
    const row = plateValueRows(plate()).find(candidate => candidate.name === 'Drug X wells')!;
    getState().updateProtocol(draft => removePlateRow(draft, row));
    expect(plate().stain).toEqual({ 'p:A2': 'fmo' });
    expect(plate().stainedIn).toEqual({});
  });
});

describe('a series left on no well', () => {
  const paintedWith = (id: string, seriesIds: string[]): PlateMap => ({
    ...newPlateMap(),
    id,
    plates: [{ id: `${id}p`, labware: '96', name: '' }],
    lines: [{ id: 'drug', name: '', role: 'auto', values: [{ id: 'y', text: 'Compound Y' }] }],
    samples: Object.fromEntries(
      seriesIds.map((seriesId, index) => [
        `${id}p:A${index + 1}`,
        { drug: { valueId: 'y', seriesId, seriesPoint: 0 } },
      ])
    ),
  });

  beforeEach(() =>
    getState().openProtocol(
      produce(boardWith(), draft => {
        draft.series['typed'] = { typedValues: ['10:1', '5:1'] };
        draft.series['nameless'] = { top: '10', unit: 'µM', dilutionFactor: '3' };
        draft.series['named'] = { top: '10', unit: 'µM', dilutionFactor: '3', materialId: 'm1' };
        draft.series['shared'] = { top: '1', unit: 'µM', dilutionFactor: '2' };
        draft.plateMaps.push(
          paintedWith('map', ['typed', 'nameless', 'named', 'shared']),
          paintedWith('other', ['shared'])
        );
      }),
      'series.json'
    )
  );

  const seriesIds = () => Object.keys(getState().protocol.series);
  const dilutionSubjects = () => dilutionRuns(getState().protocol).map(run => run.subject);

  it('goes with its last wells when nothing but the wells names it', () => {
    getState().updateProtocol(draft => {
      const [plateMap] = draft.plateMaps;
      for (const key of ['mapp:A1', 'mapp:A2', 'mapp:A3', 'mapp:A4']) delete plateMap.samples[key];
      normalizePlateMap(plateMap);
    });
    expect(seriesIds()).toEqual(['named', 'shared']);
    expect(dilutionSubjects()).toEqual(['Compound Y', 'Drug']);
  });

  it('goes with its plate map, and stays while another plate map still holds it', () => {
    getState().updateProtocol(draft => removePlateMap(draft, 'map'));
    expect(seriesIds()).toEqual(['named', 'shared']);
    expect(dilutionSubjects()).toEqual(['Compound Y', 'Drug']);
  });

  it('stays in Dilutions under its material, with its names on the board', () => {
    getState().updateProtocol(draft => removePlateMap(draft, 'map'));
    expect(getState().board.names.has(nameKey('Drug top conc.'))).toBe(true);
  });
});

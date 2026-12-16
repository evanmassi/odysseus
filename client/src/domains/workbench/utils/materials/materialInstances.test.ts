import { blankProtocol } from '../protocolFile/blankProtocol';

import { instanceListOf } from './instanceLists';
import { EMPTY_LAB_MEMORY, knownInstances, learnFromMaterials } from './labMemory';
import {
  addCustomInstanceField,
  addInstance,
  findInstance,
  moveIntoInstances,
  recallInstance,
  instanceColumns,
  instanceFieldChoices,
  instanceSummaries,
  instanceSubjectNames,
  instancesIn,
  materialIdsInUse,
  startInstances,
  toggleInstanceField,
  type ListedMaterial,
} from './materialInstances';
import { rememberedInstancesOf } from './materialInstances';
import { materialFromGuess } from './materialItems';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const listed = (item: MaterialItem): ListedMaterial => {
  if (!item.instances) throw new Error('no list');
  return item as ListedMaterial;
};

const pbmc = (): ListedMaterial => {
  const item = materialFromGuess(
    { group: 'bio', type: 'Primary cells', name: 'PBMC', values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  startInstances(item, instanceListOf(item).starting, []);
  return listed(item);
};

const withMaterials = (...items: MaterialItem[]): Protocol => {
  const protocol = blankProtocol();
  protocol.materials.items = items;
  return protocol;
};

describe('a donors list', () => {
  it('starts with the default fields and keeps an existing list', () => {
    const item = pbmc();
    expect(instanceColumns(item).map(column => column.label)).toEqual([
      'Internal ID',
      'Source ID',
      'Source',
      'Lot / vial',
      'Cells per vial',
      'Total cell conc.',
      'Viability',
      'Live cell conc.',
      'Vol.',
      'Total cells',
      'Live cells',
    ]);
    addInstance(item, 'Donor 1');
    startInstances(item, ['internal-id'], []);
    expect(item.instances.rows).toHaveLength(1);
  });

  it('starts a cell line’s list with its own fields and the pinned custom fields it has learned', () => {
    const item = materialFromGuess(
      { group: 'bio', type: 'Cell line', name: 'Raji', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    const freezer = {
      key: 'custom-freezer',
      label: 'Freezer',
      kind: 'text' as const,
      scope: 'material' as const,
      unit: '',
      options: [],
    };
    startInstances(item, ['passage', 'internal-id', 'custom-freezer'], [freezer]);
    expect(instanceColumns(listed(item)).map(column => column.label)).toEqual([
      'Passage',
      'Freezer',
    ]);
  });

  it('shows a recalled donor’s filled fields, hides and adds fields', () => {
    const item = pbmc();
    item.instances.shownFields = ['internal-id'];
    addInstance(item, ' Donor 2 ', {
      values: { 'lot-vial': '7', 'internal-id': 'D-9' },
      units: {},
    });
    expect(item.instances.rows[0].name).toBe('Donor 2');
    expect(item.instances.shownFields).toEqual(['internal-id', 'lot-vial']);
    toggleInstanceField(item, 'internal-id', []);
    addCustomInstanceField(item.instances, 'Freezer box');
    expect(instanceColumns(item).map(column => column.label)).toEqual([
      'Lot / vial',
      'Freezer box',
    ]);
  });
});

describe('donors on the plate', () => {
  it('finds a donor by the name on the plate and sums up its ID and lot', () => {
    const item = pbmc();
    addInstance(item, 'Donor 1', {
      values: { 'internal-id': 'D-12', 'lot-vial': '3' },
      units: {},
    });
    const protocol = withMaterials(item);
    expect(findInstance(instancesIn(protocol), 'donor 1')?.instance.name).toBe('Donor 1');
    expect(findInstance(instancesIn(protocol), 'Donor 2')).toBeUndefined();
    expect(Object.values(instanceSummaries(protocol))).toEqual(['PBMC · ID D-12 · Lot 3']);
  });

  it('sums up the Internal ID when a donor has both, else its Source ID', () => {
    const item = pbmc();
    addInstance(item, 'Donor 1', {
      values: { 'internal-id': 'D2044.PBMC', 'source-id': '2044' },
      units: {},
    });
    addInstance(item, 'Donor 2', { values: { 'source-id': '3128' }, units: {} });
    expect(Object.values(instanceSummaries(withMaterials(item)))).toEqual([
      'PBMC · ID D2044.PBMC',
      'PBMC · Source ID 3128',
    ]);
  });

  it('leaves out of the summary what the name already says, but never the lot', () => {
    const item = pbmc();
    addInstance(item, 'D2044.PBMC', { values: { 'internal-id': 'D2044.PBMC' }, units: {} });
    addInstance(item, 'D3128 PBMC', { values: { 'lot-vial': '3' }, units: {} });
    addInstance(item, 'Donor 3', { values: { 'lot-vial': '3' }, units: {} });
    expect(Object.values(instanceSummaries(withMaterials(item)))).toEqual([
      '',
      'Lot 3',
      'PBMC · Lot 3',
    ]);
  });
});

describe('naming a specific one in calculations', () => {
  it('uses its own name, adding its material only when another material has one of the same name', () => {
    const blood = pbmc();
    addInstance(blood, 'Donor 1');
    addInstance(blood, 'D2044');
    const monocytes = materialFromGuess(
      {
        group: 'bio',
        type: 'Primary cells',
        name: 'Monocytes',
        values: {},
        why: '',
        source: 'list',
      },
      EMPTY_LAB_MEMORY
    );
    startInstances(monocytes, [], []);
    addInstance(listed(monocytes), 'Donor 1');
    const protocol = withMaterials(blood, monocytes);
    expect(instancesIn(protocol).map(instanceSubjectNames(protocol))).toEqual([
      'PBMC Donor 1',
      'D2044',
      'Monocytes Donor 1',
    ]);
  });
});

describe('remembered donors', () => {
  it('remembers donors with an ID under their material and offers them there, skipping ones listed', () => {
    const item = pbmc();
    addInstance(item, 'Donor 1', { values: { 'internal-id': 'D-12' }, units: {} });
    addInstance(item, 'Donor 2');
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(memory.instances['pbmc'].map(entry => entry.name)).toEqual(['Donor 1']);
    expect(knownInstances(memory, item, 'd-1', []).map(entry => entry.name)).toEqual(['Donor 1']);
    expect(knownInstances(memory, item, 'donor', []).map(entry => entry.name)).toEqual(['Donor 1']);
    expect(knownInstances(memory, { name: 'Jurkat' }, 'd-1', [])).toEqual([]);
    expect(knownInstances(memory, item, 'd-1', item.instances.rows)).toEqual([]);
  });

  it('remembers a donor by either ID and keeps it once when its Internal ID comes later', () => {
    const item = pbmc();
    const instance = addInstance(item, 'D2044', {
      values: { 'source-id': '2044' },
      units: {},
    });
    const bySource = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(knownInstances(bySource, item, '2044', []).map(known => known.name)).toEqual(['D2044']);
    instance.values['internal-id'] = 'D2044.PBMC';
    const byBoth = learnFromMaterials(bySource, [item]);
    expect(byBoth.instances['pbmc']).toEqual([
      { name: 'D2044', values: { 'source-id': '2044', 'internal-id': 'D2044.PBMC' }, units: {} },
    ]);
    const relisted = [{ id: 'x', name: 'Other', values: { 'source-id': '2044' }, units: {} }];
    expect(knownInstances(byBoth, item, 'd2044', relisted)).toEqual([]);
  });

  it('fills the blanks of a listed donor with the same name instead of adding it twice', () => {
    const item = pbmc();
    addInstance(item, 'D4007', { values: { 'internal-id': 'D4007' }, units: {} });
    recallInstance(item, {
      name: 'D4007',
      values: { 'internal-id': 'D4007.PBMC', 'cells-per-vial': '5.00E+7' },
      units: {},
    });
    recallInstance(item, {
      name: 'D2044',
      values: { 'internal-id': 'D2044.PBMC' },
      units: {},
    });
    expect(item.instances.rows.map(row => [row.name, row.values])).toEqual([
      ['D4007', { 'internal-id': 'D4007', 'cells-per-vial': '5.00E+7' }],
      ['D2044', { 'internal-id': 'D2044.PBMC' }],
    ]);
  });

  it('offers remembered fields and brings one in when it is turned on', () => {
    const item = pbmc();
    const freezer = {
      ...instanceFieldChoices(item, [])[0].definition,
      key: 'custom-freezer',
      label: 'Freezer',
    };
    expect(instanceFieldChoices(item, [freezer]).at(-1)).toEqual({
      definition: freezer,
      isShown: false,
    });
    toggleInstanceField(item, 'custom-freezer', [freezer]);
    expect(instanceColumns(item).at(-1)?.label).toBe('Freezer');
    toggleInstanceField(item, 'custom-unknown', []);
    expect(item.instances.shownFields).not.toContain('custom-unknown');
  });

  it('learns custom donor fields that are shown, for that type of material', () => {
    const item = pbmc();
    addCustomInstanceField(item.instances, 'Freezer box');
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(memory.instanceFields['bio|Primary cells'].map(field => field.label)).toEqual([
      'Freezer box',
    ]);
  });

  it('forgets what was typed in a column you made, and keeps the rest of the donor', () => {
    const item = pbmc();
    addCustomInstanceField(item.instances, 'Freezer box');
    addInstance(item, 'D4007', {
      values: {
        'internal-id': 'D4007.PBMC',
        'cells-per-vial': '5.00E+7',
        'custom-freezer-box': '12',
      },
      units: {},
    });
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(memory.instances['pbmc']).toEqual([
      {
        name: 'D4007',
        values: { 'internal-id': 'D4007.PBMC', 'cells-per-vial': '5.00E+7' },
        units: {},
      },
    ]);
  });
});

describe('lots of a reagent', () => {
  it('offers a lot typed on the material row in its Lots list, and remembers Lots rows by name', () => {
    const cd3 = materialFromGuess(
      { group: 'ab', type: 'Antibody', name: 'Anti-CD3', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    Object.assign(cd3.values, { lot: 'B312845', expires: '2027-03-01' });
    const fromRow = learnFromMaterials(EMPTY_LAB_MEMORY, [cd3]);
    startInstances(cd3, instanceListOf(cd3).starting, []);
    const lots = listed(cd3);
    const [offered] = knownInstances(fromRow, lots, 'b312', []);
    expect(offered.name).toBe('B312845');
    recallInstance(lots, offered);
    expect(lots.instances.rows[0]).toMatchObject({
      name: 'B312845',
      values: { expires: '2027-03-01' },
    });
    addInstance(lots, 'B356201', { values: { expires: '2028-01-01' }, units: {} });
    const fromList = learnFromMaterials(fromRow, [lots]);
    expect(rememberedInstancesOf(fromList, lots).map(entry => entry.name)).toEqual([
      'B312845',
      'B356201',
    ]);
  });
});

describe('making a material a donor', () => {
  it('moves it under the cell material, carrying the fields a donor has, counts included', () => {
    const stray = materialFromGuess(
      { group: 'unsorted', type: '', name: 'Donor 1 (spare)', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    Object.assign(stray.values, {
      lot: 'L7',
      source: 'Blood bank',
      'internal-id': 'D-101',
      viability: '92',
      'total-cell-conc': '1e6',
    });
    const host = pbmc();
    const protocol = withMaterials(host, stray);
    moveIntoInstances(protocol, stray.id, host.id);
    const [instance] = host.instances.rows;
    expect(instance).toMatchObject({
      name: 'Donor 1',
      values: {
        'lot-vial': 'L7',
        source: 'Blood bank',
        'internal-id': 'D-101',
        viability: '92',
        'total-cell-conc': '1e6',
      },
    });
    expect(instancesIn(protocol)).toHaveLength(1);
    expect(protocol.materials.items).toEqual([host]);
  });

  it('leaves a material where it is while another card points at it', () => {
    const stray = materialFromGuess(
      { group: 'unsorted', type: '', name: 'Donor 1', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    const host = pbmc();
    const protocol = withMaterials(host, stray);
    protocol.calculations.items.push({
      id: 'c1',
      name: 'Donor 1 cells',
      materialId: stray.id,
      formula: '2',
      unit: '',
    });
    moveIntoInstances(protocol, stray.id, host.id);
    expect(protocol.materials.items).toEqual([host, stray]);
    expect(host.instances.rows).toEqual([]);
  });
});

describe('materials in use', () => {
  it('lists every material another part of the protocol points at, or that has a recipe or parts', () => {
    const material = (name: string) =>
      materialFromGuess(
        { group: 'unsorted', type: '', name, values: {}, why: '', source: 'list' },
        EMPTY_LAB_MEMORY
      );
    const [mix, ingredient, kit, part, antibody, loose] = [
      'Mix',
      'Ingredient',
      'Kit',
      'Part',
      'Antibody',
      'Loose',
    ].map(material);
    mix.recipe = [{ id: 'r1', materialId: ingredient.id, amount: '1', unit: 'mL' }];
    part.kitId = kit.id;
    const protocol = withMaterials(mix, ingredient, kit, part, antibody, loose);
    protocol.flowCytometryPanels.push({
      id: 'p1',
      title: 'Panel',
      markers: [{ id: 'k1', materialId: antibody.id, detectorId: '', staining: 'Surface' }],
      stains: [],
    });
    expect(materialIdsInUse(protocol)).toEqual([mix.id, ingredient.id, kit.id, antibody.id].sort());
  });
});

import { blankProtocol } from '../protocolFile/blankProtocol';

import {
  STARTING_INSTANCE_FIELDS,
  addCustomInstanceField,
  addInstance,
  findInstance,
  moveIntoInstances,
  recallInstance,
  instanceColumns,
  instanceFieldChoices,
  instanceSummaries,
  instancesIn,
  startInstances,
  toggleInstanceField,
} from './materialInstances';
import { materialFromGuess } from './materialItems';
import { EMPTY_LAB_MEMORY, knownInstances, learnFromMaterials } from './materialMemory';

import type { MaterialItem, MaterialInstances, Protocol } from '@odysseus/shared-schemas';

const pbmc = (): MaterialItem => {
  const item = materialFromGuess(
    { group: 'bio', type: 'Primary cells', name: 'PBMC', values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  startInstances(item, STARTING_INSTANCE_FIELDS, []);
  return item;
};

const listOf = (item: MaterialItem): MaterialInstances => {
  if (!item.instances) throw new Error('no donors list');
  return item.instances;
};

const withMaterials = (...items: MaterialItem[]): Protocol => {
  const protocol = blankProtocol();
  protocol.materials.items = items;
  return protocol;
};

describe('a donors list', () => {
  it('starts with the default fields and keeps an existing list', () => {
    const item = pbmc();
    expect(instanceColumns(listOf(item)).map(column => column.label)).toEqual([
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
    addInstance(listOf(item), 'Donor 1');
    startInstances(item, ['internal-id'], []);
    expect(listOf(item).rows).toHaveLength(1);
  });

  it('starts with pinned custom fields it has learned', () => {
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
    startInstances(item, ['internal-id', 'custom-freezer'], [freezer]);
    expect(instanceColumns(listOf(item)).map(column => column.label)).toEqual([
      'Internal ID',
      'Freezer',
    ]);
  });

  it('shows a recalled donor’s filled fields, hides and adds fields', () => {
    const instances = listOf(pbmc());
    instances.shownFields = ['internal-id'];
    addInstance(instances, ' Donor 2 ', {
      values: { 'lot-vial': '7', 'internal-id': 'D-9' },
      units: {},
    });
    expect(instances.rows[0].name).toBe('Donor 2');
    expect(instances.shownFields).toEqual(['internal-id', 'lot-vial']);
    toggleInstanceField(instances, 'internal-id', []);
    addCustomInstanceField(instances, 'Freezer box');
    expect(instanceColumns(instances).map(column => column.label)).toEqual([
      'Lot / vial',
      'Freezer box',
    ]);
  });
});

describe('donors on the plate', () => {
  it('finds a donor by the name on the plate and sums up its ID and lot', () => {
    const item = pbmc();
    addInstance(listOf(item), 'Donor 1', {
      values: { 'internal-id': 'D-12', 'lot-vial': '3' },
      units: {},
    });
    const protocol = withMaterials(item);
    expect(findInstance(instancesIn(protocol), 'donor 1')?.instance.name).toBe('Donor 1');
    expect(findInstance(instancesIn(protocol), 'Donor 2')).toBeUndefined();
    expect(instanceSummaries(protocol)).toEqual([
      { name: 'Donor 1', summary: 'PBMC · ID D-12 · Lot 3' },
    ]);
  });

  it('sums up the Internal ID when a donor has both, else its Source ID', () => {
    const item = pbmc();
    addInstance(listOf(item), 'Donor 1', {
      values: { 'internal-id': 'D2044.PBMC', 'source-id': '2044' },
      units: {},
    });
    addInstance(listOf(item), 'Donor 2', { values: { 'source-id': '3128' }, units: {} });
    expect(instanceSummaries(withMaterials(item)).map(instance => instance.summary)).toEqual([
      'PBMC · ID D2044.PBMC',
      'PBMC · Source ID 3128',
    ]);
  });
});

describe('remembered donors', () => {
  it('remembers donors with an ID and offers them by ID or name, skipping ones listed', () => {
    const item = pbmc();
    addInstance(listOf(item), 'Donor 1', { values: { 'internal-id': 'D-12' }, units: {} });
    addInstance(listOf(item), 'Donor 2');
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(Object.keys(memory.instances)).toEqual(['d12']);
    expect(knownInstances(memory, 'd-1', []).map(knownInstance => knownInstance.name)).toEqual([
      'Donor 1',
    ]);
    expect(
      knownInstances(memory, 'donor', []).map(knownInstance => knownInstance.material)
    ).toEqual(['PBMC']);
    expect(knownInstances(memory, 'd-1', listOf(item).rows)).toEqual([]);
  });

  it('remembers a donor by either ID and keeps it once when its Internal ID comes later', () => {
    const item = pbmc();
    const instance = addInstance(listOf(item), 'D2044', {
      values: { 'source-id': '2044' },
      units: {},
    });
    const bySource = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(Object.keys(bySource.instances)).toEqual(['2044']);
    expect(knownInstances(bySource, '2044', []).map(known => known.name)).toEqual(['D2044']);
    instance.values['internal-id'] = 'D2044.PBMC';
    const byBoth = learnFromMaterials(bySource, [item]);
    expect(Object.keys(byBoth.instances)).toEqual(['d2044pbmc']);
    expect(knownInstances(byBoth, '2044', []).map(known => known.name)).toEqual(['D2044']);
    const relisted = [{ values: { 'source-id': '2044' } }];
    expect(knownInstances(byBoth, 'd2044', relisted)).toEqual([]);
  });

  it('fills the blanks of a listed donor with the same name instead of adding it twice', () => {
    const instances = listOf(pbmc());
    addInstance(instances, 'D4007', { values: { 'internal-id': 'D4007' }, units: {} });
    recallInstance(instances, {
      name: 'D4007',
      values: { 'internal-id': 'D4007.PBMC', 'cells-per-vial': '5.00E+7' },
      units: {},
    });
    recallInstance(instances, {
      name: 'D2044',
      values: { 'internal-id': 'D2044.PBMC' },
      units: {},
    });
    expect(instances.rows.map(row => [row.name, row.values])).toEqual([
      ['D4007', { 'internal-id': 'D4007', 'cells-per-vial': '5.00E+7' }],
      ['D2044', { 'internal-id': 'D2044.PBMC' }],
    ]);
  });

  it('offers remembered fields and brings one in when it is turned on', () => {
    const item = pbmc();
    const instances = listOf(item);
    const freezer = {
      ...instanceFieldChoices(instances, [])[0].definition,
      key: 'custom-freezer',
      label: 'Freezer',
    };
    expect(instanceFieldChoices(instances, [freezer]).at(-1)).toEqual({
      definition: freezer,
      isShown: false,
    });
    toggleInstanceField(instances, 'custom-freezer', [freezer]);
    expect(instanceColumns(instances).at(-1)?.label).toBe('Freezer');
    toggleInstanceField(instances, 'custom-unknown', []);
    expect(instances.shownFields).not.toContain('custom-unknown');
  });

  it('learns custom donor fields that are shown', () => {
    const item = pbmc();
    addCustomInstanceField(listOf(item), 'Freezer box');
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(memory.instanceFields.map(field => field.label)).toEqual(['Freezer box']);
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
    const [instance] = listOf(host).rows;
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
});

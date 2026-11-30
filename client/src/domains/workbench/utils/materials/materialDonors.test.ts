import { blankProtocol } from '../protocolFile/blankProtocol';

import {
  STARTING_DONOR_FIELDS,
  addCustomDonorField,
  addDonor,
  findDonor,
  moveIntoDonors,
  recallDonor,
  donorColumns,
  donorFieldChoices,
  donorSummaries,
  donorsIn,
  startDonors,
  toggleDonorField,
} from './materialDonors';
import { materialFromGuess } from './materialItems';
import { EMPTY_LAB_MEMORY, knownDonors, learnFromMaterials } from './materialMemory';

import type { MaterialItem, ExperimentDonors, Protocol } from '@odysseus/shared-schemas';

const pbmc = (): MaterialItem => {
  const item = materialFromGuess(
    { group: 'bio', type: 'Primary cells', name: 'PBMC', values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  startDonors(item, STARTING_DONOR_FIELDS, []);
  return item;
};

const listOf = (item: MaterialItem): ExperimentDonors => {
  if (!item.donors) throw new Error('no donors list');
  return item.donors;
};

const withMaterials = (...items: MaterialItem[]): Protocol => {
  const protocol = blankProtocol();
  protocol.materials.items = items;
  return protocol;
};

describe('a donors list', () => {
  it('starts with the default fields and keeps an existing list', () => {
    const item = pbmc();
    expect(donorColumns(listOf(item)).map(column => column.label)).toEqual([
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
    addDonor(listOf(item), 'Donor 1');
    startDonors(item, ['internal-id'], []);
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
    startDonors(item, ['internal-id', 'custom-freezer'], [freezer]);
    expect(donorColumns(listOf(item)).map(column => column.label)).toEqual([
      'Internal ID',
      'Freezer',
    ]);
  });

  it('shows a recalled donor’s filled fields, hides and adds fields', () => {
    const donors = listOf(pbmc());
    donors.shownFields = ['internal-id'];
    addDonor(donors, ' Donor 2 ', { values: { 'lot-vial': '7', 'internal-id': 'D-9' }, units: {} });
    expect(donors.rows[0].name).toBe('Donor 2');
    expect(donors.shownFields).toEqual(['internal-id', 'lot-vial']);
    toggleDonorField(donors, 'internal-id', []);
    addCustomDonorField(donors, 'Freezer box');
    expect(donorColumns(donors).map(column => column.label)).toEqual(['Lot / vial', 'Freezer box']);
  });
});

describe('donors on the plate', () => {
  it('finds a donor by the name on the plate and sums up its ID and lot', () => {
    const item = pbmc();
    addDonor(listOf(item), 'Donor 1', {
      values: { 'internal-id': 'D-12', 'lot-vial': '3' },
      units: {},
    });
    const protocol = withMaterials(item);
    expect(findDonor(donorsIn(protocol), 'donor 1')?.donor.name).toBe('Donor 1');
    expect(findDonor(donorsIn(protocol), 'Donor 2')).toBeUndefined();
    expect(donorSummaries(protocol)).toEqual([
      { name: 'Donor 1', summary: 'PBMC · ID D-12 · Lot 3' },
    ]);
  });

  it('sums up the Internal ID when a donor has both, else its Source ID', () => {
    const item = pbmc();
    addDonor(listOf(item), 'Donor 1', {
      values: { 'internal-id': 'D2044.PBMC', 'source-id': '2044' },
      units: {},
    });
    addDonor(listOf(item), 'Donor 2', { values: { 'source-id': '3128' }, units: {} });
    expect(donorSummaries(withMaterials(item)).map(donor => donor.summary)).toEqual([
      'PBMC · ID D2044.PBMC',
      'PBMC · Source ID 3128',
    ]);
  });
});

describe('remembered donors', () => {
  it('remembers donors with an ID and offers them by ID or name, skipping ones listed', () => {
    const item = pbmc();
    addDonor(listOf(item), 'Donor 1', { values: { 'internal-id': 'D-12' }, units: {} });
    addDonor(listOf(item), 'Donor 2');
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(Object.keys(memory.donors)).toEqual(['d12']);
    expect(knownDonors(memory, 'd-1', []).map(knownDonor => knownDonor.name)).toEqual(['Donor 1']);
    expect(knownDonors(memory, 'donor', []).map(knownDonor => knownDonor.material)).toEqual([
      'PBMC',
    ]);
    expect(knownDonors(memory, 'd-1', listOf(item).rows)).toEqual([]);
  });

  it('remembers a donor by either ID and keeps it once when its Internal ID comes later', () => {
    const item = pbmc();
    const donor = addDonor(listOf(item), 'D2044', { values: { 'source-id': '2044' }, units: {} });
    const bySource = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(Object.keys(bySource.donors)).toEqual(['2044']);
    expect(knownDonors(bySource, '2044', []).map(known => known.name)).toEqual(['D2044']);
    donor.values['internal-id'] = 'D2044.PBMC';
    const byBoth = learnFromMaterials(bySource, [item]);
    expect(Object.keys(byBoth.donors)).toEqual(['d2044pbmc']);
    expect(knownDonors(byBoth, '2044', []).map(known => known.name)).toEqual(['D2044']);
    const relisted = [{ values: { 'source-id': '2044' } }];
    expect(knownDonors(byBoth, 'd2044', relisted)).toEqual([]);
  });

  it('fills the blanks of a listed donor with the same name instead of adding it twice', () => {
    const donors = listOf(pbmc());
    addDonor(donors, 'D4007', { values: { 'internal-id': 'D4007' }, units: {} });
    recallDonor(donors, {
      name: 'D4007',
      values: { 'internal-id': 'D4007.PBMC', 'cells-per-vial': '5.00E+7' },
      units: {},
    });
    recallDonor(donors, { name: 'D2044', values: { 'internal-id': 'D2044.PBMC' }, units: {} });
    expect(donors.rows.map(row => [row.name, row.values])).toEqual([
      ['D4007', { 'internal-id': 'D4007', 'cells-per-vial': '5.00E+7' }],
      ['D2044', { 'internal-id': 'D2044.PBMC' }],
    ]);
  });

  it('offers remembered fields and brings one in when it is turned on', () => {
    const item = pbmc();
    const donors = listOf(item);
    const freezer = {
      ...donorFieldChoices(donors, [])[0].definition,
      key: 'custom-freezer',
      label: 'Freezer',
    };
    expect(donorFieldChoices(donors, [freezer]).at(-1)).toEqual({
      definition: freezer,
      isShown: false,
    });
    toggleDonorField(donors, 'custom-freezer', [freezer]);
    expect(donorColumns(donors).at(-1)?.label).toBe('Freezer');
    toggleDonorField(donors, 'custom-unknown', []);
    expect(donors.shownFields).not.toContain('custom-unknown');
  });

  it('learns custom donor fields that are shown', () => {
    const item = pbmc();
    addCustomDonorField(listOf(item), 'Freezer box');
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [item]);
    expect(memory.donorFields.map(field => field.label)).toEqual(['Freezer box']);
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
    moveIntoDonors(protocol, stray.id, host.id);
    const [donor] = listOf(host).rows;
    expect(donor).toMatchObject({
      name: 'Donor 1',
      values: {
        'lot-vial': 'L7',
        source: 'Blood bank',
        'internal-id': 'D-101',
        viability: '92',
        'total-cell-conc': '1e6',
      },
    });
    expect(donorsIn(protocol)).toHaveLength(1);
    expect(protocol.materials.items).toEqual([host]);
  });
});

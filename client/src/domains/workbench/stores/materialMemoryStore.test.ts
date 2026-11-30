import {
  knownDonors,
  materialKnowledge,
  startingDonorFieldsOf,
} from '../utils/materials/materialMemory';

import savedLabMemory from './fixtures/labMemory.json';
import { useMaterialMemoryStore } from './materialMemoryStore';

const LAB_MEMORY_KEY = 'odysseus-workbench-lab-memory';

const boxField = {
  key: 'custom-box',
  label: 'Box',
  kind: 'text',
  unit: '',
  options: [],
};

async function reloadWith(memory: unknown, version = 4) {
  localStorage.setItem(LAB_MEMORY_KEY, JSON.stringify({ state: { memory }, version }));
  await useMaterialMemoryStore.persist.rehydrate();
  return useMaterialMemoryStore.getState().memory;
}

describe('lab memory saved in the browser', () => {
  afterEach(() => localStorage.removeItem(LAB_MEMORY_KEY));

  it('comes back exactly as it was saved', async () => {
    expect(await reloadWith(savedLabMemory)).toEqual(savedLabMemory);
  });

  it('loads memory saved before kit parts with none remembered', async () => {
    const { kitParts: _kitParts, ...beforeKitParts } = savedLabMemory;
    expect((await reloadWith(beforeKitParts)).kitParts).toEqual({});
  });

  it('adds the ranked starting fields to pins saved before them, once', async () => {
    const pins = (await reloadWith(savedLabMemory, 1)).startingFields['bio'];
    expect(pins.slice(0, 3)).toEqual(['source', 'total-cell-conc', 'viability']);
    expect(pins).toEqual(expect.arrayContaining(['short-name', 'species', 'medium']));
  });

  it('moves a Donor ID to Internal ID, sorts what it kept by scope and forgets cell counts, once', async () => {
    const memory = await reloadWith(
      {
        ...savedLabMemory,
        materials: {
          pbmc: {
            group: 'bio',
            type: 'Primary cells',
            values: { 'donor-id': 'D4007', lot: '4007', viability: '95.3', 'custom-box': 'B2' },
            units: {},
            customFields: [{ ...boxField, scope: 'protocol' }],
            shownFields: ['species', 'donor-id', 'lot'],
          },
        },
        startingFields: { bio: ['species', 'donor-or-animal-id'] },
        donors: {
          d4007pbmc: {
            name: 'D4007',
            material: 'PBMC',
            values: { 'donor-id': 'D4007.PBMC', 'total-cell-conc': '2.93E+6', volume: '10' },
            units: {},
          },
        },
        startingDonorFields: { bio: ['donor-id', 'viability'] },
        fields: { 'bio|Primary cells': [{ ...boxField, scope: 'protocol' }] },
      },
      2
    );
    expect({
      material: memory.materials['pbmc'].values,
      lots: memory.lots['pbmc'],
      fieldScopes: memory.fields['bio|Primary cells'].map(field => field.scope),
      shown: memory.materials['pbmc'].shownFields,
      pins: memory.startingFields['bio'].slice(0, 3),
      donor: memory.donors['d4007pbmc'].values,
      donorPins: memory.startingDonorFields['bio'],
      found: knownDonors(memory, 'D4007.PBMC', []).map(donor => donor.name),
    }).toEqual({
      material: { 'custom-box': 'B2' },
      fieldScopes: ['material'],
      lots: [{ values: { 'internal-id': 'D4007', lot: '4007' }, units: {} }],
      shown: ['species', 'internal-id', 'source-id', 'lot'],
      pins: ['species', 'internal-id', 'source-id'],
      donor: { 'internal-id': 'D4007.PBMC' },
      donorPins: ['internal-id', 'source-id', 'viability'],
      found: ['D4007'],
    });
  });

  it('clears cell counts left in memory marked version 3', async () => {
    const memory = await reloadWith(
      {
        ...savedLabMemory,
        donors: {
          d4007pbmc: {
            name: 'D4007',
            material: 'PBMC',
            values: {
              'internal-id': 'D4007.PBMC',
              'cells-per-vial': '5.00E+7',
              'total-cell-conc': '2.93E+6',
            },
            units: {},
          },
        },
      },
      3
    );
    expect(memory.donors['d4007pbmc'].values).toEqual({
      'internal-id': 'D4007.PBMC',
      'cells-per-vial': '5.00E+7',
    });
  });

  it('still offers what it remembers in a new protocol', async () => {
    const memory = await reloadWith(savedLabMemory);
    const knowledge = materialKnowledge(memory, {
      materials: { items: [], customGroups: [] },
      fluors: [],
    });
    expect({
      donor: knownDonors(memory, 'D-01', []).map(donor => `${donor.name} of ${donor.material}`),
      donorFields: memory.donorFields.map(field => field.label),
      pinnedDonorColumns: startingDonorFieldsOf(memory, 'bio'),
      fluors: knowledge.fluors.map(fluor => fluor.name),
      type: knowledge.knownTypes.get('celllinea')?.type,
    }).toEqual({
      donor: ['Donor 1 of PBMC'],
      donorFields: ['Freeze note'],
      pinnedDonorColumns: ['internal-id', 'viability', 'live-cell-conc'],
      fluors: ['Qx Fluor 512'],
      type: 'Cell line',
    });
  });
});

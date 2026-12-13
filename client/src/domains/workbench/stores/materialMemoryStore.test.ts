import { LAB_MEMORY_VERSION } from '@odysseus/shared-schemas';

import { labMemoryKey } from '../services/WorkbenchAccountService';
import {
  EMPTY_LAB_MEMORY,
  knownInstances,
  materialKnowledge,
  rememberKind,
  startingInstanceFieldsOf,
} from '../utils/materials/materialMemory';

import savedLabMemory from './fixtures/labMemory.json';
import savedVersion5 from './fixtures/labMemoryVersion5.json';
import { openLabMemory, resetLabMemory, useMaterialMemoryStore } from './materialMemoryStore';

const boxField = {
  key: 'custom-box',
  label: 'Box',
  kind: 'text',
  unit: '',
  options: [],
};

const PBMC = { name: 'PBMC', group: 'bio', type: 'Primary cells', values: {} };
const DONOR_KIND = 'bio|Primary cells';

const { instances, instanceFields, startingInstanceFields, ...sharedMemory } = savedVersion5;
const savedBeforeInstances = {
  ...sharedMemory,
  donors: instances,
  donorFields: instanceFields,
  startingDonorFields: startingInstanceFields,
};

async function reloadWith(memory: unknown, version = LAB_MEMORY_VERSION) {
  localStorage.setItem(labMemoryKey('ana'), JSON.stringify({ state: { memory }, version }));
  await openLabMemory('ana');
  return useMaterialMemoryStore.getState().memory;
}

describe('lab memory saved in the browser', () => {
  afterEach(() => {
    resetLabMemory();
    localStorage.clear();
  });

  it('is kept per account, and letting go of it leaves the saved one alone', async () => {
    await reloadWith(savedLabMemory);
    resetLabMemory();
    expect(useMaterialMemoryStore.getState().memory).toEqual(EMPTY_LAB_MEMORY);
    await openLabMemory('ben');
    expect(useMaterialMemoryStore.getState().memory).toEqual(EMPTY_LAB_MEMORY);
    useMaterialMemoryStore.getState().rememberKind('HeLa', 'bio', 'Cell line');
    await openLabMemory('ana');
    expect(useMaterialMemoryStore.getState().memory).toEqual(savedLabMemory);
  });

  it('comes back exactly as it was saved', async () => {
    expect(await reloadWith(savedLabMemory)).toEqual(savedLabMemory);
  });

  it('loads memory saved before kit parts with none remembered', async () => {
    const { kitParts: _kitParts, ...beforeKitParts } = savedLabMemory;
    expect((await reloadWith(beforeKitParts)).kitParts).toEqual({});
  });

  it('adds the ranked starting fields to pins saved before them, once', async () => {
    const pins = (await reloadWith(savedBeforeInstances, 1)).startingFields['bio'];
    expect(pins.slice(0, 3)).toEqual(['source', 'total-cell-conc', 'viability']);
    expect(pins).toEqual(expect.arrayContaining(['short-name', 'species', 'medium']));
  });

  it('moves a Donor ID to Internal ID, sorts what it kept by scope and forgets cell counts, once', async () => {
    const memory = await reloadWith(
      {
        ...savedBeforeInstances,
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
      remembered: memory.instances['pbmc'],
      fieldScopes: memory.fields['bio|Primary cells'].map(field => field.scope),
      shown: memory.materials['pbmc'].shownFields,
      pins: memory.startingFields['bio'].slice(0, 3),
      instancePins: memory.startingInstanceFields[DONOR_KIND],
      found: knownInstances(memory, PBMC, 'D4007.PBMC', []).map(instance => instance.name),
    }).toEqual({
      material: { 'custom-box': 'B2' },
      remembered: [
        { name: '4007', values: { 'internal-id': 'D4007', lot: '4007' }, units: {} },
        { name: 'D4007', values: { 'internal-id': 'D4007.PBMC' }, units: {} },
      ],
      fieldScopes: ['material'],
      shown: ['species', 'internal-id', 'source-id', 'lot'],
      pins: ['species', 'internal-id', 'source-id'],
      instancePins: ['internal-id', 'source-id', 'viability'],
      found: ['D4007'],
    });
  });

  it('clears cell counts left in memory marked version 3', async () => {
    const memory = await reloadWith(
      {
        ...savedBeforeInstances,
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
    expect(memory.instances['pbmc']).toEqual([
      {
        name: 'D4007',
        values: { 'internal-id': 'D4007.PBMC', 'cells-per-vial': '5.00E+7' },
        units: {},
      },
    ]);
  });

  it('renames what it kept per donor and the lot scope of memory marked version 4, once', async () => {
    const lotField = { ...boxField, scope: 'lot' };
    const memory = await reloadWith(
      {
        ...savedBeforeInstances,
        donorFields: [lotField],
        fields: { 'bio|Primary cells': [lotField] },
      },
      4
    );
    expect({
      instances: memory.instances,
      pins: memory.startingInstanceFields,
      scopes: [
        memory.instanceFields[DONOR_KIND][0].scope,
        memory.fields['bio|Primary cells'][0].scope,
      ],
      oldKeys: Object.keys(memory).filter(key => /donor|^lots$/i.test(key)),
    }).toEqual({
      instances: savedLabMemory.instances,
      pins: savedLabMemory.startingInstanceFields,
      scopes: ['instance', 'instance'],
      oldKeys: [],
    });
  });

  it('files what it remembered per lot and per donor under each material, from memory marked version 5', async () => {
    expect(await reloadWith(savedVersion5, 5)).toEqual(savedLabMemory);
  });

  it('keeps remembering, without throwing, when the browser storage is full', () => {
    const before = useMaterialMemoryStore.getState().memory;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    try {
      expect(() =>
        useMaterialMemoryStore.getState().rememberKind('HeLa', 'bio', 'Cell line')
      ).not.toThrow();
    } finally {
      setItem.mockRestore();
    }
    expect(useMaterialMemoryStore.getState().memory).not.toBe(before);
  });

  it('still offers what it remembers in a new protocol', async () => {
    const memory = await reloadWith(savedLabMemory);
    const knowledge = materialKnowledge(memory, {
      materials: { items: [], customGroups: [] },
      fluors: [],
    });
    expect({
      instance: knownInstances(memory, PBMC, 'D-01', []).map(instance => instance.name),
      instanceFields: memory.instanceFields[DONOR_KIND].map(field => field.label),
      pinnedInstanceColumns: startingInstanceFieldsOf(memory, PBMC),
      fluors: knowledge.fluors.map(fluor => fluor.name),
      type: knowledge.knownTypes.get('celllinea')?.type,
    }).toEqual({
      instance: ['Donor 1'],
      instanceFields: ['Freeze note'],
      pinnedInstanceColumns: ['internal-id', 'viability', 'live-cell-conc'],
      fluors: ['Qx Fluor 512'],
      type: 'Cell line',
    });
  });
});

describe('lab memory in two tabs of one account', () => {
  it('takes what the other tab learned, so neither overwrites the other', async () => {
    await openLabMemory('ana');
    const { memory } = useMaterialMemoryStore.getState();
    const fromOtherTab = {
      state: { memory: rememberKind(memory, 'HeLa', 'bio', 'Cell line') },
      version: LAB_MEMORY_VERSION,
    };
    localStorage.setItem(labMemoryKey('ana'), JSON.stringify(fromOtherTab));
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: labMemoryKey('ana'),
        newValue: JSON.stringify(fromOtherTab),
      })
    );
    useMaterialMemoryStore.getState().rememberKind('Jurkat', 'bio', 'Cell line');
    expect(Object.keys(useMaterialMemoryStore.getState().memory.knownTypes).sort()).toEqual([
      'hela',
      'jurkat',
    ]);
  });
});

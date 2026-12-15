import { LAB_MEMORY_VERSION } from '@odysseus/shared-schemas';

import { labMemoryKey } from '../services/WorkbenchAccountService';
import {
  EMPTY_LAB_MEMORY,
  knownInstances,
  materialKnowledge,
  rememberKind,
  startingInstanceFieldsOf,
} from '../utils/materials/labMemory';

import savedLabMemory from './fixtures/labMemory.json';
import { openLabMemory, resetLabMemory, useLabMemoryStore } from './labMemoryStore';

const PBMC = { name: 'PBMC', group: 'bio', type: 'Primary cells', values: {} };
const DONOR_KIND = 'bio|Primary cells';

async function reloadWith(memory: unknown) {
  localStorage.setItem(
    labMemoryKey('ana'),
    JSON.stringify({ state: { memory }, version: LAB_MEMORY_VERSION })
  );
  await openLabMemory('ana');
  return useLabMemoryStore.getState().memory;
}

describe('lab memory saved in the browser', () => {
  afterEach(() => {
    resetLabMemory();
    localStorage.clear();
  });

  it('is kept per account, and letting go of it leaves the saved one alone', async () => {
    await reloadWith(savedLabMemory);
    resetLabMemory();
    expect(useLabMemoryStore.getState().memory).toEqual(EMPTY_LAB_MEMORY);
    await openLabMemory('ben');
    expect(useLabMemoryStore.getState().memory).toEqual(EMPTY_LAB_MEMORY);
    useLabMemoryStore.getState().rememberKind('HeLa', 'bio', 'Cell line');
    await openLabMemory('ana');
    expect(useLabMemoryStore.getState().memory).toEqual(savedLabMemory);
  });

  it('comes back exactly as it was saved', async () => {
    expect(await reloadWith(savedLabMemory)).toEqual(savedLabMemory);
  });

  it('loads a copy saved before control names were remembered, with none remembered yet', async () => {
    const { controlNames: _controlNames, ...savedBefore } = savedLabMemory;
    expect(await reloadWith(savedBefore)).toEqual({ ...savedLabMemory, controlNames: {} });
  });

  it('keeps remembering, without throwing, when the browser storage is full', () => {
    const before = useLabMemoryStore.getState().memory;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    try {
      expect(() =>
        useLabMemoryStore.getState().rememberKind('HeLa', 'bio', 'Cell line')
      ).not.toThrow();
    } finally {
      setItem.mockRestore();
    }
    expect(useLabMemoryStore.getState().memory).not.toBe(before);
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
    const { memory } = useLabMemoryStore.getState();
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
    useLabMemoryStore.getState().rememberKind('Jurkat', 'bio', 'Cell line');
    expect(Object.keys(useLabMemoryStore.getState().memory.knownTypes).sort()).toEqual([
      'hela',
      'jurkat',
    ]);
  });
});

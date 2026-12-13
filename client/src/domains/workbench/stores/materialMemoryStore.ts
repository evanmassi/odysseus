import { LAB_MEMORY_VERSION } from '@odysseus/shared-schemas';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { upgradedLabMemory } from '../utils/materials/labMemoryUpgrade';
import {
  EMPTY_LAB_MEMORY,
  learnFromMaterials,
  rememberFluors,
  rememberKind,
  rememberName,
  replaceFluor,
  toggleStartingField,
  withLoadedMemory,
  type PinnedFields,
} from '../utils/materials/materialMemory';

import type { LabMemory, MaterialItem, ProtocolFluor } from '@odysseus/shared-schemas';

const LAB_MEMORY_KEY = 'odysseus-workbench-lab-memory';

const labMemoryStorage: StateStorage = {
  getItem: name => localStorage.getItem(name),
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {
      // PITFALL: persist writes synchronously inside every action; a full or blocked localStorage must not throw mid-edit.
    }
  },
  removeItem: name => localStorage.removeItem(name),
};

interface MaterialMemoryState {
  memory: LabMemory;
  rememberKind: (name: string, group: string, type: string) => void;
  rememberName: (from: string, to: string) => void;
  learnFromMaterials: (items: readonly MaterialItem[]) => void;
  rememberFluors: (fluors: readonly ProtocolFluor[]) => void;
  replaceFluor: (replacedName: string, fluor: ProtocolFluor) => void;
  toggleStartingField: (
    pins: PinnedFields,
    pinKey: string,
    key: string,
    current: readonly string[]
  ) => void;
  loadMemory: (loaded: LabMemory) => void;
}

export const useMaterialMemoryStore = create<MaterialMemoryState>()(
  persist(
    set => ({
      memory: EMPTY_LAB_MEMORY,
      loadMemory: loaded => set(state => ({ memory: withLoadedMemory(state.memory, loaded) })),
      rememberKind: (name, group, type) =>
        set(state => ({ memory: rememberKind(state.memory, name, group, type) })),
      rememberName: (from, to) =>
        set(state => {
          const memory = rememberName(state.memory, from, to);
          return memory === state.memory ? state : { memory };
        }),
      learnFromMaterials: items =>
        set(state => {
          const memory = learnFromMaterials(state.memory, items);
          return memory === state.memory ? state : { memory };
        }),
      rememberFluors: fluors =>
        set(state => {
          const memory = rememberFluors(state.memory, fluors);
          return memory === state.memory ? state : { memory };
        }),
      replaceFluor: (replacedName, fluor) =>
        set(state => ({ memory: replaceFluor(state.memory, replacedName, fluor) })),
      toggleStartingField: (pins, pinKey, key, current) =>
        set(state => ({ memory: toggleStartingField(state.memory, pins, pinKey, key, current) })),
    }),
    {
      name: LAB_MEMORY_KEY,
      storage: createJSONStorage(() => labMemoryStorage),
      version: LAB_MEMORY_VERSION,
      partialize: state => ({ memory: state.memory }),
      migrate: (persisted, version) => {
        const saved = (persisted as { memory?: Record<string, unknown> } | undefined)?.memory;
        return saved ? { memory: upgradedLabMemory(saved, version) } : persisted;
      },
      // PITFALL: memory saved before a field was added to LabMemory lacks it; fill from the empty shape.
      merge: (persisted, current) => ({
        ...current,
        memory: {
          ...EMPTY_LAB_MEMORY,
          ...(persisted as Partial<MaterialMemoryState> | undefined)?.memory,
        },
      }),
    }
  )
);

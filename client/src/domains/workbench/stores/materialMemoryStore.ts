import { LAB_MEMORY_VERSION } from '@odysseus/shared-schemas';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { groupStartingFields, withDefaultStartingFields } from '../utils/materials/materialItems';
import {
  EMPTY_LAB_MEMORY,
  learnFromMaterials,
  rememberFluors,
  rememberKind,
  rememberName,
  startingInstanceFieldsOf,
  toggleStartingField,
  withLoadedMemory,
  withInstanceNames,
  withSplitDonorIds,
  withRenamedScopes,
  withValuesByScope,
  type PinnedFields,
} from '../utils/materials/materialMemory';

import type { LabMemory, MaterialItem, ProtocolFluor } from '@odysseus/shared-schemas';

const LAB_MEMORY_KEY = 'odysseus-workbench-lab-memory';
const RANKED_FIELDS_VERSION = 2;
const SCOPED_MEMORY_VERSION = 4;
const INSTANCE_MEMORY_VERSION = 5;

interface MaterialMemoryState {
  memory: LabMemory;
  rememberKind: (name: string, group: string, type: string) => void;
  rememberName: (from: string, to: string) => void;
  learnFromMaterials: (items: readonly MaterialItem[]) => void;
  rememberFluors: (fluors: readonly ProtocolFluor[]) => void;
  toggleStartingField: (pins: PinnedFields, group: string, key: string) => void;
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
      toggleStartingField: (pins, group, key) =>
        set(state => ({
          memory: toggleStartingField(
            state.memory,
            pins,
            group,
            key,
            pins === 'startingFields'
              ? groupStartingFields(state.memory, group)
              : startingInstanceFieldsOf(state.memory, group)
          ),
        })),
    }),
    {
      name: LAB_MEMORY_KEY,
      version: LAB_MEMORY_VERSION,
      partialize: state => ({ memory: state.memory }),
      migrate: (persisted, version) => {
        let memory: Partial<LabMemory> | undefined = (
          persisted as { memory?: Partial<LabMemory> } | undefined
        )?.memory;
        if (!memory) return persisted;
        if (version < INSTANCE_MEMORY_VERSION) memory = withInstanceNames(memory);
        if (version < RANKED_FIELDS_VERSION && memory.startingFields) {
          memory = { ...memory, startingFields: withDefaultStartingFields(memory.startingFields) };
        }
        if (version < SCOPED_MEMORY_VERSION) {
          memory = withValuesByScope(withRenamedScopes(withSplitDonorIds(memory)));
        }
        return { memory };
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

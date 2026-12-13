import { create } from 'zustand';

import type { Fluor } from '../utils/fluors/fluorCatalog';

interface FluorAddRequest {
  id: number;
  typedName: string;
  edited?: Fluor;
  onSaved: (name: string) => void;
}

interface FluorAddState {
  request: FluorAddRequest | undefined;
  askToAdd: (typedName: string, onSaved: (name: string) => void) => void;
  askToEdit: (edited: Fluor, onSaved: (name: string) => void) => void;
  close: () => void;
}

let nextRequestId = 1;

export const useFluorAddStore = create<FluorAddState>(set => ({
  request: undefined,
  askToAdd: (typedName, onSaved) => set({ request: { id: nextRequestId++, typedName, onSaved } }),
  askToEdit: (edited, onSaved) =>
    set({ request: { id: nextRequestId++, typedName: edited.name, edited, onSaved } }),
  close: () => set({ request: undefined }),
}));

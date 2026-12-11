import { useMemo } from 'react';

import { useMaterialMemoryStore } from '../stores/materialMemoryStore';
import { useWorkbenchStore } from '../stores/workbenchStore';
import { guessMaterial, type MaterialKnowledge } from '../utils/materials/materialGuesser';
import { materialKnowledge } from '../utils/materials/materialMemory';

import { useReferenceMatches } from './useReferenceMatches';

export function useMaterialKnowledge(shownNames: readonly string[]): MaterialKnowledge {
  const materials = useWorkbenchStore(state => state.protocol.materials);
  const fluors = useWorkbenchStore(state => state.protocol.fluors);
  const memory = useMaterialMemoryStore(state => state.memory);
  const known = useMemo(
    () => materialKnowledge(memory, { materials, fluors }),
    [memory, materials, fluors]
  );
  const lookupNames = useMemo(
    () => shownNames.flatMap(name => [name, guessMaterial(name, known).name]),
    [shownNames, known]
  );
  const referenceMatches = useReferenceMatches(lookupNames);
  return useMemo(() => ({ ...known, referenceMatches }), [known, referenceMatches]);
}

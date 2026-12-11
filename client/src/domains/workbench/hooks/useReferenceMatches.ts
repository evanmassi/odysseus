import { useMemo } from 'react';

import { useQuery } from '@tanstack/react-query';

import { CACHE_TIMES } from '@app/cache/queryClient';
import { queryKeys } from '@app/cache/queryKeys';
import { useDebounce } from '@shared/hooks';

import { ReferenceListService } from '../services/ReferenceListService';
import {
  groupMatchesByKey,
  referenceLookupKeys,
  type ReferenceMatches,
} from '../utils/materials/referenceGuess';

const TYPING_PAUSE_MS = 300;
const KEY_SEPARATOR = '\n';
const NO_MATCHES: ReferenceMatches = new Map();

export function useReferenceMatches(names: readonly string[]): ReferenceMatches {
  const pausedKeys = useDebounce(referenceLookupKeys(names).join(KEY_SEPARATOR), TYPING_PAUSE_MS);
  const keys = useMemo(() => (pausedKeys ? pausedKeys.split(KEY_SEPARATOR) : []), [pausedKeys]);
  const { data } = useQuery({
    queryKey: queryKeys.referenceLists.lookup(keys),
    queryFn: () => ReferenceListService.lookup(keys),
    enabled: keys.length > 0,
    staleTime: CACHE_TIMES.STABLE.staleTime,
    gcTime: CACHE_TIMES.STABLE.gcTime,
    networkMode: 'always',
  });
  return useMemo(() => (data ? groupMatchesByKey(data) : NO_MATCHES), [data]);
}

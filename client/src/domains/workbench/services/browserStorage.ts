import { QUERY_CACHE_KEY } from '@app/cache/cacheStorageKeys';

type StoreOutcome = 'stored' | 'full' | 'blocked';

const isFull = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'QuotaExceededError';

function tryToStore(key: string, value: string): StoreOutcome {
  try {
    localStorage.setItem(key, value);
    return 'stored';
  } catch (error) {
    return isFull(error) ? 'full' : 'blocked';
  }
}

export function storeInBrowser(key: string, value: string): StoreOutcome {
  const outcome = tryToStore(key, value);
  if (outcome !== 'full') return outcome;
  // PITFALL: the inventory's offline copy shares this space and downloads again; what's typed in the workbench can't.
  localStorage.removeItem(QUERY_CACHE_KEY);
  return tryToStore(key, value);
}

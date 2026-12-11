import { logger } from '@infra/logger';
import { env } from '@shared/config';

import { QUERY_CACHE_KEY } from './cacheStorageKeys';
import { queryClient, setupQueryPersistence } from './queryClient';
import { queryKeys } from './queryKeys';

describe('the saved query cache', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    queryClient.clear();
    localStorage.clear();
  });

  it('never saves a name lookup, so typed material names stay out of the browser storage', async () => {
    vi.stubGlobal('__BUILD_ID__', 'test-build');
    setupQueryPersistence();
    await new Promise(resolve => setTimeout(resolve, 0));
    queryClient.setQueryData(queryKeys.researchers.list('saved-lab'), []);
    queryClient.setQueryData(queryKeys.referenceLists.lookup(['undisclosed-drug']), []);
    await vi.waitFor(() => expect(localStorage.getItem(QUERY_CACHE_KEY)).toContain('saved-lab'), {
      timeout: 3000,
    });
    expect(localStorage.getItem(QUERY_CACHE_KEY)).not.toContain('undisclosed-drug');
  });
});

describe('a failed query', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    queryClient.clear();
  });

  it('logs which kind of query failed, never the typed names in its key', async () => {
    vi.spyOn(env, 'isDev').mockReturnValue(true);
    const logged = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    await queryClient
      .fetchQuery({
        queryKey: queryKeys.referenceLists.lookup(['undisclosed-drug']),
        queryFn: () => Promise.reject(new Error('The lists are not on this computer yet')),
        retry: false,
      })
      .catch(() => undefined);
    expect(logged).toHaveBeenCalledWith(
      'Query failed',
      expect.objectContaining({ queryKey: 'referenceLists' })
    );
    expect(JSON.stringify(logged.mock.calls)).not.toContain('undisclosed-drug');
  });
});

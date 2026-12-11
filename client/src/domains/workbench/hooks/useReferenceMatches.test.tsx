import type { ReactNode } from 'react';

import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';

import { queryClient } from '@app/cache/queryClient';

import { ReferenceListService } from '../services/ReferenceListService';

import { useReferenceMatches } from './useReferenceMatches';

const withQueries = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe('looking names up in the big lists', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it('still looks names up while the browser reports being offline', async () => {
    onlineManager.setOnline(false);
    vi.spyOn(ReferenceListService, 'lookup').mockResolvedValue([
      { key: 'hela', list: 'cellosaurus', id: 'CVCL_0030', name: 'HeLa', facts: {} },
    ]);
    const { result } = renderHook(() => useReferenceMatches(['HeLa']), { wrapper: withQueries });
    await waitFor(() => expect(result.current.get('hela')).toHaveLength(1));
  });
});

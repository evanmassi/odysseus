import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';

import { useWorkbenchStore } from '../stores/workbenchStore';
import { listsAnswered, lookUpListed } from '../utils/materials/fixtures/listedNames';
import { guessMaterial } from '../utils/materials/materialGuesser';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';

import { useMaterialKnowledge } from './useMaterialKnowledge';

vi.mock('../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

const withQueries = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('what the workbench knows about the names on screen', () => {
  beforeEach(() => {
    lookUpListed.mockClear();
    useWorkbenchStore.getState().openProtocol(blankProtocol(), 'names.json');
  });

  it('files a name only the lists know once they answer, read as the name it guesses', async () => {
    const names = ['NCI-H1975 ATCC CRL-5908'];
    const { result } = renderHook(() => useMaterialKnowledge(names), { wrapper: withQueries });
    await listsAnswered('ncih1975');
    expect(guessMaterial(names[0], result.current)).toMatchObject({
      group: 'bio',
      type: 'Cell line',
    });
  });

  it('looks nothing up while no name is on screen', async () => {
    renderHook(() => useMaterialKnowledge([]), { wrapper: withQueries });
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(lookUpListed).not.toHaveBeenCalled();
  });
});

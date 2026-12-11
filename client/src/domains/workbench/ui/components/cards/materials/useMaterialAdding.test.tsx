import type { ReactNode } from 'react';

import { normalizeMaterialKey } from '@odysseus/shared-schemas';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/materialMemory';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { useMaterialAdding } from './useMaterialAdding';

vi.mock('../../../../services/ReferenceListService', () => ({
  ReferenceListService: { lookup: () => Promise.resolve([]) },
}));

const QX_700 = { name: 'Qx 700', lasers: [640], peak: 700 };

describe('adding a kit from the add bar', () => {
  it('copies a fluor of your own that one of its remembered parts carries into the file', () => {
    const memory = {
      ...EMPTY_LAB_MEMORY,
      fluors: { [normalizeMaterialKey(QX_700.name)]: QX_700 },
      kitParts: {
        [normalizeMaterialKey('Human IL-6 DuoSet ELISA')]: [
          'IL-6 capture antibody',
          'Streptavidin Qx 700',
        ],
      },
    };
    useMaterialMemoryStore.setState({ memory });
    useWorkbenchStore.getState().openProtocol(blankProtocol(), 'kit.json');
    const queryClient = new QueryClient();
    const { result } = renderHook(() => useMaterialAdding(() => undefined), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    });
    act(() => result.current.changeText('Human IL-6 DuoSet ELISA'));
    act(() => result.current.submit());
    const { materials, fluors } = useWorkbenchStore.getState().protocol;
    const part = materials.items.find(item => item.name === 'Streptavidin Qx 700');
    expect(part?.values['conjugate']).toBe(QX_700.name);
    expect(fluors).toEqual([QX_700]);
  });
});

import type { ReactNode } from 'react';

import { normalizeMaterialKey } from '@odysseus/shared-schemas';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { produce } from 'immer';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { KITS_GROUP } from '../../../../utils/materials/materialCatalog';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/materialMemory';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { useMaterialAdding } from './useMaterialAdding';

import type { MaterialItem } from '@odysseus/shared-schemas';

vi.mock('../../../../services/ReferenceListService', () => ({
  ReferenceListService: { lookup: () => Promise.resolve([]) },
}));

const QX_700 = { name: 'Qx 700', lasers: [640], peak: 700 };

const addingHook = () => {
  const queryClient = new QueryClient();
  return renderHook(() => useMaterialAdding(() => undefined), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
};

const setAside = (id: string, name: string, more: Partial<MaterialItem>): MaterialItem => ({
  id,
  group: 'media',
  type: 'Buffer',
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: true,
  recipe: [],
  ...more,
});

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
    const { result } = addingHook();
    act(() => result.current.changeText('Human IL-6 DuoSet ELISA'));
    act(() => result.current.submit());
    const { materials, fluors } = useWorkbenchStore.getState().protocol;
    const part = materials.items.find(item => item.name === 'Streptavidin Qx 700');
    expect(part?.values['conjugate']).toBe(QX_700.name);
    expect(fluors).toEqual([QX_700]);
  });
});

describe('adding a material that is set aside', () => {
  it('fills only its empty fields from what was typed', () => {
    useMaterialMemoryStore.setState({ memory: EMPTY_LAB_MEMORY });
    const protocol = produce(blankProtocol(), draft => {
      draft.materials.items.push(
        setAside('drug', 'Drug X', {
          group: 'chem',
          type: 'Drug or inhibitor',
          values: { source: 'Selleck' },
        })
      );
    });
    useWorkbenchStore.getState().openProtocol(protocol, 'drug.json');
    const { result } = addingHook();
    act(() => result.current.changeText('Drug X 1 mM'));
    act(() => result.current.submit());
    expect(useWorkbenchStore.getState().protocol.materials.items).toMatchObject([
      {
        id: 'drug',
        isSetAside: false,
        values: { source: 'Selleck', 'stock-concentration': '1' },
        units: { 'stock-concentration': 'mM' },
      },
    ]);
  });

  it('brings a kit back when a part it covers is typed', () => {
    useMaterialMemoryStore.setState({ memory: EMPTY_LAB_MEMORY });
    const protocol = produce(blankProtocol(), draft => {
      draft.materials.items.push(
        setAside('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
        setAside('part', 'Annexin V binding buffer', { kitId: 'kit', isSetAside: false })
      );
    });
    useWorkbenchStore.getState().openProtocol(protocol, 'kit.json');
    const { result } = addingHook();
    act(() => result.current.changeText('Annexin V binding buffer'));
    act(() => result.current.submit());
    const { items } = useWorkbenchStore.getState().protocol.materials;
    expect(items.map(item => [item.id, item.isSetAside])).toEqual([
      ['kit', false],
      ['part', false],
    ]);
  });
});

describe('adding a kit that is set aside', () => {
  it('brings it back with its parts, as Restore does', () => {
    useMaterialMemoryStore.setState({ memory: EMPTY_LAB_MEMORY });
    const protocol = produce(blankProtocol(), draft => {
      draft.materials.items.push(
        setAside('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
        setAside('part', 'Annexin V binding buffer', { kitId: 'kit', isSetAside: false }),
        setAside('apart', 'Annexin V FITC', { kitId: 'kit' })
      );
    });
    useWorkbenchStore.getState().openProtocol(protocol, 'kit.json');
    const { result } = addingHook();
    act(() => result.current.changeText('Annexin V kit'));
    act(() => result.current.submit());
    const { items } = useWorkbenchStore.getState().protocol.materials;
    expect(items.map(item => [item.id, item.isSetAside])).toEqual([
      ['kit', false],
      ['part', false],
      ['apart', true],
    ]);
  });

  it('does not add its usual parts again when it was set aside without any', () => {
    const kitParts = { [normalizeMaterialKey('Annexin V kit')]: ['Annexin V FITC'] };
    useMaterialMemoryStore.setState({ memory: { ...EMPTY_LAB_MEMORY, kitParts } });
    const protocol = produce(blankProtocol(), draft => {
      draft.materials.items.push(
        setAside('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' })
      );
    });
    useWorkbenchStore.getState().openProtocol(protocol, 'kit.json');
    const { result } = addingHook();
    act(() => result.current.changeText('Annexin V kit'));
    act(() => result.current.submit());
    expect(useWorkbenchStore.getState().protocol.materials.items).toHaveLength(1);
  });
});

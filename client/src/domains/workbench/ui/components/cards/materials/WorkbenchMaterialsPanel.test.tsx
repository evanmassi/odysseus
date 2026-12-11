import { normalizeMaterialKey } from '@odysseus/shared-schemas';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { firstCardOrNew } from '../../../../utils/cards/createCard';
import { KITS_GROUP } from '../../../../utils/materials/materialCatalog';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/materialMemory';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { setWellsText } from '../../../../utils/plateMap/wellEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchMaterialsPanel } from './WorkbenchMaterialsPanel';

import type { MaterialItem, PlateMap } from '@odysseus/shared-schemas';

const material = (id: string, name: string, more: Partial<MaterialItem> = {}): MaterialItem => ({
  id,
  group: 'chem',
  type: 'Drug or inhibitor',
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
  ...more,
});

function openMaterials(items: MaterialItem[], plateMaps: PlateMap[] = []) {
  const protocol = produce(blankProtocol(), draft => {
    draft.materials.items.push(...items);
    draft.plateMaps.push(...plateMaps);
    firstCardOrNew(draft, 'materials');
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'test.json');
  const card = protocol.cards.find(candidate => candidate.type === 'materials');
  if (card?.type !== 'materials') throw new Error('no Materials card');
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RestingTooltipProvider>
        <WorkbenchMaterialsPanel card={card} />
      </RestingTooltipProvider>
    </QueryClientProvider>
  );
}

const itemOf = (id: string) =>
  useWorkbenchStore.getState().protocol.materials.items.find(item => item.id === id);

beforeEach(() => useMaterialMemoryStore.setState({ memory: EMPTY_LAB_MEMORY }));

describe('renaming a material in the Materials table', () => {
  const nameOf = (id: string) => itemOf(id)?.name;
  const typeName = (shown: string, typed: string): HTMLElement => {
    fireEvent.mouseDown(screen.getByText(shown), { button: 0 });
    const box = screen.getByRole('textbox', { name: 'Material name' });
    fireEvent.change(box, { target: { value: typed } });
    return box;
  };

  it('keeps the new name when Tab moves to the next cell', () => {
    openMaterials([material('a', 'Drug A'), material('b', 'Drug B')]);
    fireEvent.keyDown(typeName('Drug A', 'Drug Z'), { key: 'Tab' });
    expect(screen.queryByRole('textbox', { name: 'Material name' })).not.toBeInTheDocument();
    expect(nameOf('a')).toBe('Drug Z');
    const remembered = useMaterialMemoryStore.getState().memory.names;
    expect(remembered[normalizeMaterialKey('Drug A')]).toBe('Drug Z');
  });

  it('keeps the new name when another cell is clicked', () => {
    openMaterials([material('a', 'Drug A'), material('b', 'Drug B')]);
    typeName('Drug A', 'Drug Z');
    fireEvent.mouseDown(screen.getByText('Drug B'), { button: 0 });
    expect(nameOf('a')).toBe('Drug Z');
    expect(nameOf('b')).toBe('Drug B');
  });

  it('keeps the new name when the card closes before the box is left', () => {
    const { unmount } = openMaterials([material('a', 'Drug A')]);
    typeName('Drug A', 'Drug Z');
    unmount();
    expect(nameOf('a')).toBe('Drug Z');
  });

  it('writes Greek letters and keeps a kit part under its kit when Tab leaves', () => {
    openMaterials([
      material('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
      material('part', 'Annexin V binding buffer', { kitId: 'kit' }),
      material('a', 'TNF'),
    ]);
    fireEvent.keyDown(typeName('TNF', 'TNF-alpha'), { key: 'Tab' });
    expect(nameOf('a')).toBe('TNF-α');
    fireEvent.keyDown(typeName('Binding buffer', 'Binding buffer 2'), { key: 'Tab' });
    expect(nameOf('part')).toBe('Annexin V binding buffer 2');
  });

  it('saves a name left by blur once, not again when the box closes', () => {
    openMaterials([material('a', 'Drug A'), material('b', 'Drug B')]);
    fireEvent.blur(typeName('Drug A', 'Drug Z'));
    expect(nameOf('a')).toBe('Drug Z');
    const savedRevision = useWorkbenchStore.getState().revision;
    fireEvent.mouseDown(screen.getByText('Drug B'), { button: 0 });
    expect(useWorkbenchStore.getState().revision).toBe(savedRevision);
  });

  it('never brings back a material removed while its name is being typed', () => {
    openMaterials([material('a', 'Drug A'), material('b', 'Drug B')]);
    typeName('Drug B', 'Drug Y');
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.materials.items = draft.materials.items.filter(item => item.id !== 'b');
      })
    );
    expect(screen.queryByRole('textbox', { name: 'Material name' })).not.toBeInTheDocument();
    expect(useWorkbenchStore.getState().protocol.materials.items.map(item => item.name)).toEqual([
      'Drug A',
    ]);
  });
});

describe('renaming a donor in a material’s list', () => {
  const pbmc = () =>
    material('pbmc', 'PBMC', {
      group: 'bio',
      type: 'Primary cells',
      instances: {
        label: 'Donors',
        shownFields: [],
        customFields: [],
        rows: [{ id: 'd1', name: 'D2044', values: {}, units: {} }],
      },
    });
  const paintedPlate = (): PlateMap => {
    const plateMap: PlateMap = {
      ...newPlateMap(),
      plates: [{ id: 'p1', labware: '96', name: '' }],
      lines: [{ id: 'line', name: '', role: 'band', values: [] }],
    };
    setWellsText(plateMap, ['p1:A1', 'p1:A2'], 'line', 'D2044');
    return plateMap;
  };
  const donorName = () => itemOf('pbmc')?.instances?.rows[0].name;
  const plateText = () =>
    useWorkbenchStore.getState().protocol.plateMaps[0].lines[0].values[0].text;
  const retype = (...steps: string[]): HTMLElement => {
    const box = screen.getByRole('textbox', { name: 'Name in Donors' });
    for (const step of steps) fireEvent.change(box, { target: { value: step } });
    return box;
  };

  it('keeps the donor on the plate when its name is cleared and retyped', () => {
    openMaterials([pbmc()], [paintedPlate()]);
    expect(plateText()).toBe('D2044');
    const box = retype('', 'D', 'D2045');
    expect(box).toHaveValue('D2045');
    fireEvent.blur(box);
    expect(donorName()).toBe('D2045');
    expect(plateText()).toBe('D2045');
  });

  it('saves the retyped name on Enter, tidied like a blur', () => {
    openMaterials([pbmc()], [paintedPlate()]);
    fireEvent.keyDown(retype(' D2045-alpha '), { key: 'Enter' });
    expect(donorName()).toBe('D2045-α');
    expect(plateText()).toBe('D2045-α');
  });

  it('saves the retyped name when the card closes before the box is left', () => {
    const { unmount } = openMaterials([pbmc()], [paintedPlate()]);
    retype('', 'D2045');
    unmount();
    expect(donorName()).toBe('D2045');
    expect(plateText()).toBe('D2045');
  });
});

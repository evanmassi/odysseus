import { normalizeMaterialKey } from '@odysseus/shared-schemas';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useLabMemoryStore } from '../../../../stores/labMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { firstCardOrNew } from '../../../../utils/cards/createCard';
import { PAIR_NOTATION } from '../../../../utils/formulas/quantities';
import { listsAnswered, lookUpListed } from '../../../../utils/materials/fixtures/listedNames';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/labMemory';
import {
  ANTIBODY_GROUP,
  KITS_GROUP,
  LOT_FIELD,
  RECIPE_FIELD,
} from '../../../../utils/materials/materialCatalog';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { setWellsText } from '../../../../utils/plateMap/wellEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { MATERIAL_WARNING_TEXT } from './materialTableStyles';
import { WorkbenchMaterialsPanel } from './WorkbenchMaterialsPanel';

import type { MaterialItem, PlateMap } from '@odysseus/shared-schemas';

vi.mock('../../../../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../../../../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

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
    firstCardOrNew(draft, 'materials', draft.pages[0].id);
    for (const card of draft.cards) if (card.type === 'materials') card.isSetAsideOpen = true;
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

beforeEach(() => useLabMemoryStore.setState({ memory: EMPTY_LAB_MEMORY }));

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
    const remembered = useLabMemoryStore.getState().memory.names;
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

  it('puts the old name back on Escape and remembers nothing', () => {
    openMaterials([material('a', 'Drug A')]);
    fireEvent.keyDown(typeName('Drug A', 'Drug Z'), { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Material name' })).not.toBeInTheDocument();
    expect(nameOf('a')).toBe('Drug A');
    expect(screen.getByText('Drug A')).toBeInTheDocument();
    expect(useLabMemoryStore.getState().memory.names).toEqual({});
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

describe('the order materials are listed in', () => {
  const positions = (names: readonly string[]) => {
    const rows = screen.getAllByRole('row').map(row => row.textContent ?? '');
    return names.map(name => rows.findIndex(text => text.includes(name)));
  };

  it('is alphabetical in a section, with numbers counted and Greek letters read as letters', () => {
    openMaterials([
      material('c', 'Zinc'),
      material('a10', 'Drug A10'),
      material('tnf', 'αCD3'),
      material('a2', 'drug A2'),
    ]);
    const found = positions(['αCD3', 'drug A2', 'Drug A10', 'Zinc']);
    expect(found).not.toContain(-1);
    expect(found).toEqual([...found].sort((a, b) => a - b));
  });

  it('takes in a material added later, and those set aside', () => {
    openMaterials([
      material('z', 'Zinc'),
      material('b', 'Old B', { isSetAside: true }),
      material('a', 'Old A', { isSetAside: true }),
    ]);
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.materials.items.push(material('new', 'Aspirin'));
      })
    );
    const [aspirin, zinc] = positions(['Aspirin', 'Zinc']);
    expect(aspirin).toBeLessThan(zinc);
    const text = document.body.textContent ?? '';
    expect(text.indexOf('Old A')).toBeLessThan(text.indexOf('Old B'));
  });
});

describe('a kit changed to another type', () => {
  it('lets its parts go, so they are loose materials again', () => {
    openMaterials([
      material('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
      material('part', 'Annexin V binding buffer', { kitId: 'kit' }),
    ]);
    fireEvent.mouseDown(screen.getByText('Assay kit'), { button: 0 });
    fireEvent.click(screen.getByRole('combobox', { name: 'Type' }));
    fireEvent.click(screen.getByRole('option', { name: 'Antibody' }));
    expect(itemOf('kit')?.type).toBe('Antibody');
    expect(itemOf('part')?.kitId).toBeUndefined();
  });
});

describe('moving a material beside a kit', () => {
  const openMoves = () => {
    openMaterials([
      material('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
      material('part', 'Binding buffer', { kitId: 'kit' }),
      material('loose', 'Annexin V 24A11'),
    ]);
    const box = screen.getByRole('combobox', { name: /^Move Annexin V 24A11/ });
    fireEvent.click(box);
    const choices = document.getElementById(box.getAttribute('aria-controls') ?? '');
    if (!choices) throw new Error('no choices');
    return within(choices);
  };

  it('offers the kit’s parts, its lots and the lots of each part once', () => {
    const choices = openMoves().getAllByRole('option');
    expect(choices.map(option => option.textContent)).toEqual([
      'Annexin V kit · Parts',
      'Annexin V kit · Lots',
      'Binding buffer · Lots',
    ]);
  });

  it('makes it one of the part’s lots when those are chosen', () => {
    fireEvent.click(openMoves().getByRole('option', { name: 'Binding buffer · Lots' }));
    expect(itemOf('loose')).toBeUndefined();
    expect(screen.getByRole('textbox', { name: 'Name in Lots' })).toHaveValue('Annexin V 24A11');
  });

  it('makes it one of the kit’s lots when Lots is chosen', () => {
    fireEvent.click(openMoves().getByRole('option', { name: 'Annexin V kit · Lots' }));
    expect(itemOf('loose')).toBeUndefined();
    expect(itemOf('kit')?.instances?.rows.map(row => row.name)).toEqual(['Annexin V 24A11']);
  });

  it('makes it a part of the kit when Parts is chosen', () => {
    fireEvent.click(openMoves().getByRole('option', { name: 'Annexin V kit · Parts' }));
    expect(itemOf('loose')?.kitId).toBe('kit');
    expect(itemOf('kit')?.instances).toBeUndefined();
  });
});

describe('the lots of a kit part', () => {
  beforeEach(() => {
    Element.prototype.animate = vi.fn();
  });

  const kit = () =>
    material('kit', 'Annexin V kit', {
      group: KITS_GROUP,
      type: 'Assay kit',
      shownFields: [LOT_FIELD],
      values: { [LOT_FIELD]: 'K1234' },
    });
  const lots = (...names: string[]): MaterialItem['instances'] => ({
    label: 'Lots',
    shownFields: [],
    customFields: [],
    rows: names.map(name => ({ id: name, name, values: {}, units: {} })),
  });
  const addBoxes = () => screen.queryAllByRole('textbox', { name: 'Add to Lots' });

  it('open under the part, ready to type, when Add Lots is pressed', () => {
    openMaterials([
      kit(),
      material('buffer', 'Binding buffer', { kitId: 'kit' }),
      material('dye', 'Annexin V dye', { kitId: 'kit' }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Add Lots to Binding buffer' }));
    const [box] = addBoxes();
    expect(box).toHaveFocus();
    fireEvent.change(box, { target: { value: 'L-77' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(itemOf('buffer')?.instances?.rows.map(row => row.name)).toEqual(['L-77']);
    expect(screen.getByRole('textbox', { name: 'Name in Lots' })).toHaveValue('L-77');
  });

  it('stay in view when a material that has them becomes a part', () => {
    openMaterials([kit(), material('buffer', 'Binding buffer', { instances: lots('L-77') })]);
    fireEvent.click(screen.getByRole('button', { name: 'Add a part to Annexin V kit' }));
    const box = screen.getByRole('textbox', { name: 'Add a part to Annexin V kit' });
    fireEvent.change(box, { target: { value: 'Binding buffer' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(itemOf('buffer')?.kitId).toBe('kit');
    expect(screen.getByRole('textbox', { name: 'Name in Lots' })).toHaveValue('L-77');
  });

  it('fold away with the parts of the kit', () => {
    openMaterials([
      kit(),
      material('buffer', 'Binding buffer', { kitId: 'kit', instances: lots('L-77') }),
    ]);
    expect(addBoxes()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Parts' }));
    expect(addBoxes()).toHaveLength(0);
  });
});

describe('two antibodies on one Flow cytometry panel sharing a color', () => {
  const antibody = (id: string, name: string, more: Partial<MaterialItem> = {}) =>
    material(id, name, {
      group: ANTIBODY_GROUP,
      type: 'Antibody',
      shownFields: ['conjugate'],
      values: { conjugate: 'BV421' },
      ...more,
    });
  const kit = material('kit', 'T cell kit', { group: KITS_GROUP, type: 'Antibody panel' });
  const openOnPanel = (items: MaterialItem[], markerIds: string[]) => {
    openMaterials(items);
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.flowCytometryPanels.push({
          id: 'panel',
          title: 'T cells',
          markers: markerIds.map(id => ({
            id: `row-${id}`,
            materialId: id,
            detectorId: '',
            staining: 'Surface',
          })),
          stains: [],
        });
      })
    );
  };
  const warning = () => screen.queryAllByRole('button', { name: /more than one material/ });
  const isMarked = (color: HTMLElement) => color.closest(`.${MATERIAL_WARNING_TEXT}`) !== null;

  it('warns once and marks both when they are parts of a kit', () => {
    openOnPanel(
      [kit, antibody('a', 'CD4', { kitId: 'kit' }), antibody('b', 'CD8', { kitId: 'kit' })],
      ['a', 'b']
    );
    expect(warning()).toHaveLength(1);
    for (const name of ['CD4', 'CD8']) {
      fireEvent.click(screen.getByRole('button', { name: `Show the fields of ${name}` }));
    }
    expect(screen.getAllByText('BV421').map(isMarked)).toEqual([true, true]);
  });

  it('warns once, under Antibodies, when a kit part shares a color with a loose antibody', () => {
    openOnPanel([kit, antibody('a', 'CD4', { kitId: 'kit' }), antibody('b', 'CD8')], ['a', 'b']);
    expect(warning()).toHaveLength(1);
    expect(isMarked(screen.getByText('BV421'))).toBe(true);
  });
});

describe('a kit set aside', () => {
  const kitWithParts = () => [
    material('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
    material('buffer', 'Annexin V binding buffer', { kitId: 'kit' }),
    material('fitc', 'Annexin V FITC', { kitId: 'kit' }),
  ];
  const setAside = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name: `Set aside ${name}` }));
  const marks = () =>
    useWorkbenchStore
      .getState()
      .protocol.materials.items.map(item => [item.id, item.isSetAside] as const);

  it('leaves a part that was set aside on its own there when the kit comes back', () => {
    Element.prototype.animate = vi.fn();
    openMaterials(kitWithParts());
    setAside('Annexin V FITC');
    setAside('Annexin V kit');
    expect(screen.queryByText('Annexin V FITC')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(marks()).toEqual([
      ['kit', false],
      ['buffer', false],
      ['fitc', true],
    ]);
    expect(screen.getByText('Binding buffer')).toBeInTheDocument();
    expect(screen.getByText('Annexin V FITC')).toBeInTheDocument();
  });

  it('marks only itself and hides its parts with it', () => {
    openMaterials(kitWithParts());
    setAside('Annexin V kit');
    expect(marks()).toEqual([
      ['kit', true],
      ['buffer', false],
      ['fitc', false],
    ]);
    expect(screen.getByRole('button', { name: 'Restore' }).closest('tr')).toHaveTextContent(
      'Annexin V kit'
    );
    expect(screen.queryByText(/binding buffer/i)).not.toBeInTheDocument();
  });
});

describe('a material set aside', () => {
  it('is brought back by a pasted list, and the review says so', () => {
    Element.prototype.animate = vi.fn();
    openMaterials([material('pbs', 'PBS', { group: 'media', type: 'Buffer', isSetAside: true })]);
    fireEvent.paste(screen.getByPlaceholderText('e.g. RPMI 1640, or paste a list'), {
      clipboardData: { getData: () => 'PBS\nDMSO' },
    });
    expect(screen.getByText('Set aside: will restore')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 material, restore 1' }));
    const { items } = useWorkbenchStore.getState().protocol.materials;
    expect(items.map(item => [item.name, item.isSetAside])).toEqual([
      ['PBS', false],
      ['DMSO', false],
    ]);
  });

  it('says every place it is still in', () => {
    const protocol = produce(blankProtocol(), draft => {
      draft.materials.items.push(
        material('fc', 'Fc block X', { group: 'ab', type: 'Fc block', isSetAside: true })
      );
      draft.flowCytometryPanels.push({
        id: 'panel',
        title: 'Flow cytometry',
        markers: [],
        stains: [
          {
            id: 'full',
            name: 'Full stain',
            markerIds: [],
            plus: [{ id: 'plus', materialId: 'fc', staining: 'Fc block' }],
          },
        ],
      });
      firstCardOrNew(draft, 'materials', draft.pages[0].id);
      const materialsCard = draft.cards.find(candidate => candidate.type === 'materials');
      if (materialsCard?.type === 'materials') materialsCard.isSetAsideOpen = true;
    });
    useWorkbenchStore.getState().openProtocol(protocol, 'test.json');
    const card = protocol.cards.find(candidate => candidate.type === 'materials');
    if (card?.type !== 'materials') throw new Error('no Materials card');
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RestingTooltipProvider>
          <WorkbenchMaterialsPanel card={card} />
        </RestingTooltipProvider>
      </QueryClientProvider>
    );
    expect(screen.getByText('Still in stain: Full stain')).toBeInTheDocument();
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

  it('puts the old name back on Escape', () => {
    openMaterials([pbmc()], [paintedPlate()]);
    const box = retype('', 'D2045');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box).toHaveValue('D2044');
    fireEvent.blur(box);
    expect(donorName()).toBe('D2044');
    expect(plateText()).toBe('D2044');
  });

  it('saves the retyped name when the card closes before the box is left', () => {
    const { unmount } = openMaterials([pbmc()], [paintedPlate()]);
    retype('', 'D2045');
    unmount();
    expect(donorName()).toBe('D2045');
    expect(plateText()).toBe('D2045');
  });
});

describe('pinning a field', () => {
  const pinIn = (opener: HTMLElement) => {
    fireEvent.click(opener);
    const [first] = screen.getAllByRole('button', { name: /^(Pin|Unpin) / });
    const field = first.getAttribute('aria-label')?.replace(/^\w+ /, '');
    const pin = () =>
      screen.getByRole('button', {
        name: name => /^(Un)?pin /i.test(name) && name.endsWith(` ${field}`),
      });
    const isPinned = () => pin().getAttribute('aria-pressed');
    const before = isPinned();
    fireEvent.click(pin());
    expect(isPinned()).not.toBe(before);
    fireEvent.click(pin());
    expect(isPinned()).toBe(before);
  };
  const addFieldButtons = () => screen.getAllByRole('button', { name: 'Add field' });

  it('shows at once in a section', () => {
    openMaterials([material('a', 'Drug A')]);
    pinIn(addFieldButtons()[0]);
  });

  it('shows at once in a material’s list', () => {
    openMaterials([
      material('pbmc', 'PBMC', {
        group: 'bio',
        type: 'Primary cells',
        instances: {
          label: 'Donors',
          shownFields: [],
          customFields: [],
          rows: [{ id: 'd1', name: 'D2044', values: {}, units: {} }],
        },
      }),
    ]);
    pinIn(addFieldButtons()[1]);
  });

  it('shows at once in a kit part’s fields', () => {
    openMaterials([
      material('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
      material('part', 'Annexin V binding buffer', { kitId: 'kit' }),
    ]);
    fireEvent.click(
      screen.getByRole('button', { name: 'Show the fields of Annexin V binding buffer' })
    );
    pinIn(addFieldButtons()[1]);
  });
});

describe('the fields a section shows', () => {
  const withSource = (id: string, name: string, more: Partial<MaterialItem> = {}) =>
    material(id, name, { shownFields: ['source'], values: { source: 'Tocris' }, ...more });
  const shows = (id: string) => itemOf(id)?.shownFields.includes('source');
  const everyKind = () => [
    withSource('shown', 'Drug A'),
    withSource('aside', 'Drug B', { isSetAside: true }),
    material('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' }),
    withSource('part', 'Annexin V inhibitor', { kitId: 'kit' }),
  ];

  it('hides a column only for what the section shows', () => {
    openMaterials(everyKind());
    fireEvent.click(screen.getByRole('button', { name: 'Hide Source' }));
    expect(['shown', 'aside', 'part'].map(shows)).toEqual([false, true, true]);
  });

  it('adds a field the section does not show, though a set-aside material shows it', () => {
    openMaterials([material('shown', 'Drug A'), ...everyKind().slice(1)]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add field' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Source' }));
    expect(['shown', 'aside', 'part'].map(shows)).toEqual([true, true, true]);
  });

  it('adds a field of your own only to what the section shows', () => {
    openMaterials(everyKind());
    fireEvent.click(screen.getAllByRole('button', { name: 'Add field' })[0]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Find or name a field' }), {
      target: { value: 'Shelf' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add "Shelf" as a field' }));
    expect(
      ['shown', 'aside', 'part'].map(id => itemOf(id)?.customFields.map(field => field.label))
    ).toEqual([['Shelf'], [], []]);
  });
});

describe('naming a new material from the card', () => {
  beforeEach(() => {
    lookUpListed.mockClear();
  });
  const kindOf = (name: string) => {
    const item = useWorkbenchStore
      .getState()
      .protocol.materials.items.find(candidate => candidate.name === name);
    return [item?.group, item?.type];
  };
  const rowOf = (name: string) => {
    const row = screen.getByText(name).closest('tr');
    if (!row) throw new Error(`no row for ${name}`);
    return within(row);
  };

  it('shows and adds a material read from the steps the way the lists say', async () => {
    openMaterials([]);
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.pages[0].steps = [
          {
            id: 's1',
            kind: 'step',
            level: 1,
            text: 'Add 50 µL of Ectoine per well.',
            isMeanwhile: false,
          },
        ];
      })
    );
    await listsAnswered('ectoine');
    expect(rowOf('Ectoine').getByText('Chemical')).toBeInTheDocument();
    fireEvent.click(rowOf('Ectoine').getByRole('button', { name: 'Add' }));
    expect(kindOf('Ectoine')).toEqual(['chem', 'Chemical']);
  });

  it('shows and adds a name from the plate the way the lists say', async () => {
    const plateMap: PlateMap = {
      ...newPlateMap(),
      plates: [{ id: 'p1', labware: '96', name: '' }],
      lines: [{ id: 'line', name: '', role: 'band', values: [] }],
    };
    setWellsText(plateMap, ['p1:A1', 'p1:A2'], 'line', 'NCI-H1975');
    openMaterials([], [plateMap]);
    await listsAnswered('ncih1975');
    expect(rowOf('NCI-H1975').getByText('Cell line')).toBeInTheDocument();
    fireEvent.click(rowOf('NCI-H1975').getByRole('button', { name: 'Add' }));
    expect(kindOf('NCI-H1975')).toEqual(['bio', 'Cell line']);
  });

  it('files a recipe ingredient the way the lists answered while it was typed', async () => {
    openMaterials([
      material('buffer', 'Buffer A', {
        group: 'media',
        type: 'Buffer',
        values: { 'recipe-note': 'base' },
        shownFields: ['recipe-note'],
      }),
    ]);
    fireEvent.mouseDown(screen.getByText('base'), { button: 0 });
    const box = screen.getByRole('textbox', { name: 'Add an ingredient' });
    fireEvent.change(box, { target: { value: 'Ectoine 1 mM' } });
    await listsAnswered('ectoine');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(kindOf('Ectoine')).toEqual(['chem', 'Chemical']);
  });

  it('files a kit part the way the lists answered while it was typed', async () => {
    Element.prototype.animate = vi.fn();
    openMaterials([material('kit', 'Annexin V kit', { group: KITS_GROUP, type: 'Assay kit' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Add a part to Annexin V kit' }));
    const box = screen.getByRole('textbox', { name: 'Add a part to Annexin V kit' });
    fireEvent.change(box, { target: { value: 'Ectoine' } });
    await listsAnswered('ectoine');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(kindOf('Ectoine')).toEqual(['chem', 'Chemical']);
  });
});

describe('moving through the Materials table from the keyboard', () => {
  const tab = (from: HTMLElement, shiftKey = false) =>
    fireEvent.keyDown(from, { key: 'Tab', shiftKey });
  const openCell = (shown: string) => fireEvent.mouseDown(screen.getByText(shown));
  const ratioBox = (part: 'first' | 'second') =>
    screen.getByRole('textbox', { name: `Stock conc., ${part} part` });
  const unitBox = () => screen.getByRole('combobox', { name: 'Stock conc., unit' });

  beforeEach(() => {
    openMaterials([
      material('drug', 'Drug', {
        shownFields: ['source', 'stock-concentration', 'storage'],
        values: { source: 'Supplier A', 'stock-concentration': '10:1', storage: 'Freezer' },
        units: { 'stock-concentration': PAIR_NOTATION },
      }),
    ]);
  });

  it('stops at both boxes of an amount and at its unit', () => {
    openCell('10:1');
    expect(ratioBox('first')).toHaveFocus();
    expect(tab(ratioBox('first'))).toBe(true);
    expect(tab(ratioBox('second'))).toBe(true);
    expect(tab(unitBox())).toBe(false);
    expect(screen.queryByRole('combobox', { name: 'Stock conc., unit' })).toBeNull();
    expect(document.activeElement?.tagName).toBe('INPUT');
  });

  it('moves on from the search box of an open list', () => {
    openCell('Drug or inhibitor');
    fireEvent.click(screen.getByRole('combobox', { name: 'Type' }));
    const search = screen.getByRole('textbox', { name: 'Search Type' });
    expect(tab(search)).toBe(false);
    expect(screen.queryByRole('combobox', { name: 'Type' })).toBeNull();
  });

  it('leaves the table from its first and last cells', () => {
    openCell('Drug');
    expect(tab(screen.getByRole('textbox', { name: 'Material name' }), true)).toBe(true);
    openCell('Freezer');
    expect(tab(screen.getByRole('combobox', { name: 'Storage' }))).toBe(true);
  });
});

describe('a recipe opened in the Materials table', () => {
  const openRecipe = () => {
    openMaterials([
      material('dmso', 'DMSO'),
      material('mix', 'Master mix', {
        shownFields: [RECIPE_FIELD],
        recipe: [{ id: 'line', materialId: 'dmso', amount: '1', unit: 'mL' }],
      }),
    ]);
    fireEvent.mouseDown(
      within(screen.getByRole('row', { name: /^Master mix/ })).getByRole('cell', { name: 'DMSO' })
    );
  };

  it('tabs through its lines, and lets Enter press their ×', () => {
    openRecipe();
    const amount = screen.getByRole('textbox', { name: 'Amount of DMSO in the mix' });
    expect(fireEvent.keyDown(amount, { key: 'Tab' })).toBe(true);
    const remove = screen.getByRole('button', { name: 'Remove DMSO from the recipe' });
    expect(fireEvent.keyDown(remove, { key: 'Enter' })).toBe(true);
    expect(remove).toBeInTheDocument();
  });
});

import { normalizePlateMap } from '@odysseus/shared-schemas';
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { produce } from 'immer';

import { CARD_ID_ATTRIBUTE } from '../../../../hooks/useShowCard';
import { useLabMemoryStore } from '../../../../stores/labMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { showPlateMap } from '../../../../utils/cards/createCard';
import { APP_ROOT_ID } from '../../../../utils/dom/appRoot';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/labMemory';
import { materialFromGuess } from '../../../../utils/materials/materialItems';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchPlateMapCardPanel } from './WorkbenchPlateMapCardPanel';

import type { PlateMap, PlateMapCard, Protocol } from '@odysseus/shared-schemas';

function ShownCard() {
  const card = useWorkbenchStore(state =>
    state.protocol.cards.find(
      (candidate): candidate is PlateMapCard => candidate.type === 'plateMap'
    )
  );
  return (
    <div id={APP_ROOT_ID}>
      <div {...{ [CARD_ID_ATTRIBUTE]: 'plate' }}>
        {card && <WorkbenchPlateMapCardPanel card={card} />}
      </div>
      <p>Another card</p>
    </div>
  );
}

const aspirinPlate: Partial<PlateMap> = {
  plates: [{ id: 'p', labware: '96', name: '' }],
  lines: [{ id: 'drug', name: 'Drug', role: 'auto', values: [{ id: 'aspirin', text: 'Aspirin' }] }],
  samples: { 'p:A1': { drug: { valueId: 'aspirin', amount: '5', unit: 'µM' } } },
};

const tubesAndFlask: Partial<PlateMap> = {
  plates: [],
  otherLabware: [
    { id: 'tubes', labware: 'tube15', count: 3 },
    { id: 'flask', labware: 'T75', count: 1 },
  ],
};

function addAspirinMaterial(draft: Protocol) {
  const aspirin = materialFromGuess(
    {
      group: 'chem',
      type: 'Drug or inhibitor',
      name: 'Aspirin',
      values: {},
      why: '',
      source: 'list',
    },
    EMPTY_LAB_MEMORY
  );
  draft.materials.items.push({ ...aspirin, id: 'm' });
}

function openPlateMap(
  plateMap: Partial<PlateMap>,
  fill: (draft: Protocol) => void = () => undefined
) {
  const protocol = produce(blankProtocol(), draft => {
    fill(draft);
    draft.plateMaps.push({ ...newPlateMap(), id: 'map', ...structuredClone(plateMap) });
    normalizePlateMap(draft.plateMaps[0]);
    showPlateMap(draft, 'map', { page: draft.pages[0].id, x: 0, y: 0, w: 6, h: 4 }, 'assay');
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'plate.json');
  render(<ShownCard />);
}

const grid = () => screen.getByRole('grid');
const press = (key: string, modifiers: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ...modifiers });
const selectedWells = () =>
  within(grid())
    .getAllByRole('gridcell', { selected: true })
    .map(well => well.dataset['wellKey']);
const editor = () => screen.queryByRole('dialog', { name: /^Edit/ });
const legend = () => screen.getByText(/Wells used/).closest<HTMLElement>('[role="presentation"]')!;
const legendBlock = (name: string) => within(legend()).getByRole('group', { name });
const menu = () => screen.queryByRole('menu', { name: 'Context menu' });

function focusWells() {
  act(() => grid().focus());
}

function openEditorOnA1() {
  fireEvent.doubleClick(within(grid()).getAllByRole('gridcell')[0]);
  return screen.getByRole('dialog', { name: 'Edit A1' });
}

const cardWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get');
beforeEach(() => {
  cardWidth.mockReturnValue(900);
});
afterAll(() => cardWidth.mockRestore());

describe('Escape in the well editor', () => {
  it('closes an open list first, then the editor', () => {
    openPlateMap(aspirinPlate);
    const unit = within(openEditorOnA1()).getByRole('combobox', { name: 'Amount, unit' });
    fireEvent.click(unit);
    expect(unit).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(unit, { key: 'Escape' });
    expect(unit).toHaveAttribute('aria-expanded', 'false');
    expect(editor()).toBeInTheDocument();
    fireEvent.keyDown(unit, { key: 'Escape' });
    expect(editor()).not.toBeInTheDocument();
  });

  it('closes an open dilution series first and goes back to its button', () => {
    openPlateMap(aspirinPlate);
    const open = within(openEditorOnA1()).getByRole('button', { name: 'Dilution' });
    fireEvent.click(open);
    const form = screen.getByRole('form', { name: 'Dilution series' });
    fireEvent.keyDown(within(form).getAllByRole('textbox')[0], { key: 'Escape' });
    expect(form).not.toBeInTheDocument();
    expect(editor()).toBeInTheDocument();
    expect(open).toHaveFocus();
    fireEvent.keyDown(open, { key: 'Escape' });
    expect(editor()).not.toBeInTheDocument();
  });

  it('leaves a line name being typed first, keeping the old name', () => {
    openPlateMap(aspirinPlate);
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Drug' }));
    const name = screen.getByRole('textbox', { name: 'Line name' });
    fireEvent.change(name, { target: { value: 'Treatment' } });
    fireEvent.keyDown(name, { key: 'Escape' });
    expect(editor()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Drug' })).toBeInTheDocument();
  });

  it('closes the open colors first and goes back to the swatch', () => {
    openPlateMap(aspirinPlate);
    const swatch = within(openEditorOnA1()).getByRole('button', { name: "Change Aspirin's color" });
    fireEvent.click(swatch);
    const [color] = within(screen.getByRole('group', { name: 'Pick a color' })).getAllByRole(
      'button'
    );
    act(() => color.focus());
    press('Escape');
    expect(screen.queryByRole('group', { name: 'Pick a color' })).not.toBeInTheDocument();
    expect(editor()).toBeInTheDocument();
    expect(swatch).toHaveFocus();
  });
});

describe('a dilution set up in the well editor', () => {
  const PLATE: Partial<PlateMap> = {
    ...aspirinPlate,
    samples: {
      'p:A1': { drug: { valueId: 'aspirin' } },
      'p:B1': { drug: { valueId: 'aspirin' } },
    },
  };
  type Line = [name: string, value: string, unit: string];
  const openAhead = (own: Line[], assaySetup: Line[], plateMap = PLATE) => {
    openPlateMap(plateMap, draft => {
      addAspirinMaterial(draft);
      draft.values.rows.push({ id: 'row', materialId: 'm' });
      draft.values.items.push(
        ...own.map(([name, value, unit]) => ({ id: `own-${name}`, row: 'row', name, value, unit })),
        ...assaySetup.map(([name, value, unit]) => ({ id: `setup-${name}`, name, value, unit }))
      );
    });
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Dilution' }));
    return screen.getByRole('form', { name: 'Dilution series' });
  };
  const savedSeries = () => Object.values(useWorkbenchStore.getState().protocol.series);
  const savedItem = (id: string) =>
    useWorkbenchStore.getState().protocol.values.items.find(item => item.id === id);
  const OWN: Line[] = [
    ['Top conc.', '300', 'nM'],
    ['Dil. factor', '3', ''],
    ['Points', '8', ''],
  ];

  it('starts with the numbers on the drug’s row in Values, and Done puts it on the wells', () => {
    const form = openAhead(OWN, []);
    expect(within(form).getByRole('textbox', { name: 'Top conc.' })).toHaveValue('300');
    expect(within(form).getByRole('combobox', { name: 'Top conc., unit' })).toHaveTextContent('nM');
    expect(within(form).getByRole('textbox', { name: 'Dil. factor, 1 in' })).toHaveValue('3');
    expect(savedSeries()).toEqual([]);
    fireEvent.click(within(form).getByRole('button', { name: 'Done' }));
    expect(savedSeries()).toMatchObject([
      { top: '300', unit: 'nM', dilutionFactor: '3', points: '8' },
    ]);
  });

  it('is put on the wells by the editor’s own Done too, and left out by Escape', () => {
    openAhead(OWN, []);
    const dialog = screen.getByRole('dialog', { name: 'Edit A1' });
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Done' })[0]);
    expect(savedSeries()).toHaveLength(1);
    cleanup();
    const form = openAhead(OWN, []);
    fireEvent.keyDown(within(form).getAllByRole('textbox')[0], { key: 'Escape' });
    press('Escape');
    expect(savedSeries()).toEqual([]);
  });

  it('changes Values when a number from there is typed over', () => {
    const form = openAhead(OWN, []);
    fireEvent.change(within(form).getByRole('textbox', { name: 'Top conc.' }), {
      target: { value: '500' },
    });
    expect(savedSeries()).toMatchObject([{ top: '500', unit: 'nM', dilutionFactor: '3' }]);
    expect(savedItem('own-Top conc.')).toMatchObject({ value: '500', unit: 'nM' });
  });

  it('keeps the amount typed in the wells as the top when Values holds only the factor', () => {
    const form = openAhead([['Dil. factor', '3', '']], [], aspirinPlate);
    expect(within(form).getByRole('textbox', { name: 'Top conc.' })).toHaveValue('5');
    expect(within(form).getByRole('textbox', { name: 'Dil. factor, 1 in' })).toHaveValue('3');
  });

  it('shows Assay setup’s numbers faded and previews them, and Done uses them', () => {
    const form = openAhead(
      [],
      [
        ['Top conc.', '300', 'nM'],
        ['Dil. factor', '3', ''],
      ]
    );
    const top = within(form).getByRole('textbox', { name: 'Top conc.' });
    expect(top).toHaveValue('');
    expect(top).toHaveAttribute('placeholder', '300');
    expect(within(form).getByRole('combobox', { name: 'Top conc., unit' })).toHaveTextContent('nM');
    expect(within(form).getByText('300')).toBeInTheDocument();
    fireEvent.click(within(form).getByRole('button', { name: 'Done' }));
    expect(savedSeries()).toMatchObject([{ top: '', dilutionFactor: '' }]);
    expect(screen.getByText('300 nM, 1:3, →')).toBeInTheDocument();
  });

  it('gives the drug its own number when one is typed over Assay setup’s', () => {
    const form = openAhead([], [['Top conc.', '300', 'nM']]);
    const top = within(form).getByRole('textbox', { name: 'Top conc.' });
    fireEvent.change(top, { target: { value: '5' } });
    fireEvent.change(top, { target: { value: '50' } });
    expect(savedSeries()).toMatchObject([{ top: '50', unit: 'nM' }]);
    expect(savedItem('setup-Top conc.')).toMatchObject({ value: '300' });
  });

  it('keeps the replicates Values holds when a dilution already made is put on the wells', () => {
    openAhead([...OWN, ['Replicates', '2', '']], []);
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.series['s'] = { top: '', unit: '', dilutionFactor: '', materialId: 'm' };
      })
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Use a dilution already made' }));
    fireEvent.click(screen.getByRole('option', { name: /Aspirin/ }));
    expect(savedSeries()).toMatchObject([{ top: '300', replicates: '2' }]);
    expect(savedItem('own-Replicates')).toMatchObject({ value: '2' });
  });

  it('says the dilution under the drug in the legend, high to low, from the value its top names', () => {
    openPlateMap(
      {
        ...PLATE,
        samples: {
          'p:A1': { drug: { valueId: 'aspirin', seriesId: 's', seriesPoint: 0 } },
          'p:A2': { drug: { valueId: 'aspirin', seriesId: 's', seriesPoint: 1 } },
        },
      },
      draft => {
        draft.values.items.push({ id: 'start', name: 'Start', value: '300', unit: 'nM' });
        draft.series['s'] = { top: 'Start', unit: '', dilutionFactor: '3' };
      }
    );
    expect(screen.getByText('300 nM → 100 nM, 1:3 dilution')).toBeInTheDocument();
    expect(screen.getByText('brighter → darker = higher → lower')).toBeInTheDocument();
  });
});

describe('naming a line in the well editor', () => {
  const nameLine = (from: HTMLElement, to: string) => {
    fireEvent.click(from);
    const box = screen.getByRole('textbox', { name: 'Line name' });
    fireEvent.change(box, { target: { value: to } });
    fireEvent.keyDown(box, { key: 'Enter' });
  };
  const lineNames = () =>
    within(editor()!).getAllByRole('button', { name: /^(Name this line|Dose|Cells)$/ });

  it('goes to the line these wells already have when a new line is given its name', () => {
    openPlateMap(aspirinPlate);
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Add line' }));
    nameLine(within(editor()!).getByRole('button', { name: 'Name this line' }), 'drug');
    expect(screen.getByRole('button', { name: 'Drug' })).toHaveFocus();
    expect(within(editor()!).queryAllByRole('button', { name: /^(Name this line|drug)$/ })).toEqual(
      []
    );
  });

  it('draws a line’s swatch the way its wells show it', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [
        { id: 'cells', name: 'Cells', role: 'stripe', values: [{ id: 'raji', text: 'Raji' }] },
      ],
      samples: { 'p:A1': { cells: { valueId: 'raji' } } },
    });
    openEditorOnA1();
    const swatch = within(editor()!).getByRole('button', { name: "Change Raji's color" });
    expect(swatch.style.boxShadow).toMatch(/^inset 0 4px 0/);
  });

  it('goes back to the name of a line just added', () => {
    openPlateMap(aspirinPlate);
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Add line' }));
    nameLine(lineNames()[0], 'Dose');
    expect(screen.getByRole('button', { name: 'Dose' })).toHaveFocus();
  });

  it('goes back to the name when it moves the wells to a line the plate already has', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [
        ...aspirinPlate.lines!,
        { id: 'cells', name: 'Cells', role: 'auto', values: [{ id: 'jurkat', text: 'Jurkat' }] },
      ],
      samples: { ...aspirinPlate.samples, 'p:B1': { cells: { valueId: 'jurkat' } } },
    });
    nameLine(within(openEditorOnA1()).getByRole('button', { name: 'Drug' }), 'Cells');
    expect(Object.keys(useWorkbenchStore.getState().protocol.plateMaps[0].samples['p:A1'])).toEqual(
      ['cells']
    );
    expect(within(editor()!).getByRole('button', { name: 'Cells' })).toHaveFocus();
  });

  it('leaves the cursor where it went when a rename onto another line finishes as it is left', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [
        ...aspirinPlate.lines!,
        { id: 'time', name: 'Time', role: 'auto', values: [{ id: 'hour', text: '1 h' }] },
        { id: 'cells', name: 'Cells', role: 'auto', values: [{ id: 'jurkat', text: 'Jurkat' }] },
      ],
      samples: {
        'p:A1': { drug: { valueId: 'aspirin' }, time: { valueId: 'hour' } },
        'p:B1': { cells: { valueId: 'jurkat' } },
      },
    });
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Drug' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Line name' }), {
      target: { value: 'Cells' },
    });
    const time = within(editor()!).getAllByRole('textbox', { name: /^What is in/ })[1];
    act(() => time.focus());
    expect(Object.keys(useWorkbenchStore.getState().protocol.plateMaps[0].samples['p:A1'])).toEqual(
      ['time', 'cells']
    );
    expect(time).toHaveFocus();
  });

  it('goes to the line the wells move to when their line is renamed after one elsewhere', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [
        {
          id: 'drug',
          name: 'Drug',
          role: 'auto',
          values: [
            { id: 'aspirin', text: 'Aspirin' },
            { id: 'ibuprofen', text: 'Ibuprofen' },
          ],
        },
        { id: 'cells', name: 'Cells', role: 'auto', values: [{ id: 'jurkat', text: 'Jurkat' }] },
      ],
      samples: {
        ...aspirinPlate.samples,
        'p:C1': { drug: { valueId: 'ibuprofen' } },
        'p:B1': { cells: { valueId: 'jurkat' } },
      },
    });
    nameLine(within(openEditorOnA1()).getByRole('button', { name: 'Drug' }), 'Cells');
    expect(Object.keys(useWorkbenchStore.getState().protocol.plateMaps[0].samples['p:A1'])).toEqual(
      ['cells']
    );
    const names = within(editor()!).getAllByRole('button', { name: /^(Drug|Cells)$/ });
    expect(names.map(name => name.textContent)).toEqual(['Cells']);
    expect(names[0]).toHaveFocus();
  });
});

describe('typing in the well editor', () => {
  const DRUG = {
    id: 'drug',
    name: 'Drug',
    role: 'stripe' as const,
    values: [
      { id: 'aspirin', text: 'Aspirin' },
      { id: 'ibuprofen', text: 'Ibuprofen' },
    ],
  };
  const CELLS = {
    id: 'cells',
    name: 'Cells',
    role: 'auto' as const,
    values: [
      { id: 'raji', text: 'Raji' },
      { id: 'jurkat', text: 'Jurkat' },
    ],
  };
  const boxes = () =>
    within(editor()!).getAllByRole<HTMLInputElement>('textbox', { name: /^What is in/ });
  const typeOver = (box: HTMLInputElement, text: string) => {
    act(() => box.focus());
    fireEvent.change(box, { target: { value: text } });
  };
  const typeLetters = (text: string) => {
    for (const letter of text) {
      const box = document.activeElement as HTMLInputElement;
      fireEvent.change(box, { target: { value: box.value + letter } });
    }
  };
  const plate = () => useWorkbenchStore.getState().protocol.plateMaps[0];
  const nameOn = (well: string, lineId: string) => {
    const valueId = plate().samples[`p:${well}`]?.[lineId]?.valueId;
    return plate()
      .lines.find(line => line.id === lineId)
      ?.values.find(value => value.id === valueId)?.text;
  };

  it('keeps the space typed after a name that is already on the plate', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [CELLS],
      samples: {
        'p:A1': { cells: { valueId: 'jurkat' } },
        'p:B1': { cells: { valueId: 'raji' } },
      },
    });
    openEditorOnA1();
    typeOver(boxes()[0], '');
    typeLetters('Raji WT');
    expect(boxes()[0]).toHaveValue('Raji WT');
    expect(nameOn('A1', 'cells')).toBe('Raji WT');
    expect(nameOn('B1', 'cells')).toBe('Raji');
  });

  it('keeps a dash typed into the name of a material', () => {
    openPlateMap(aspirinPlate, addAspirinMaterial);
    openEditorOnA1();
    act(() => boxes()[0].focus());
    typeLetters('-1');
    expect(boxes()[0]).toHaveValue('Aspirin-1');
    expect(nameOn('A1', 'drug')).toBe('Aspirin-1');
  });

  it('keeps a row, its place and the cursor in it when its name is emptied to type another', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [DRUG, CELLS],
      samples: { 'p:A1': { drug: { valueId: 'aspirin' }, cells: { valueId: 'raji' } } },
    });
    openEditorOnA1();
    const [drug] = boxes();
    typeOver(drug, '');
    expect(boxes().map(box => box.value)).toEqual(['', 'Raji']);
    expect(drug).toHaveFocus();
    typeLetters('Naproxen');
    expect(boxes().map(box => box.value)).toEqual(['Naproxen', 'Raji']);
    expect(drug).toHaveFocus();
    expect(nameOn('A1', 'drug')).toBe('Naproxen');
  });

  it('puts a retyped name back on the line it was on, with the line’s name and marks', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [DRUG],
      samples: { 'p:A1': { drug: { valueId: 'aspirin' } } },
    });
    openEditorOnA1();
    typeOver(boxes()[0], '');
    expect(plate().lines).toEqual([]);
    typeLetters('Naproxen');
    expect(plate().lines).toMatchObject([
      { id: 'drug', name: 'Drug', role: 'stripe', values: [{ text: 'Naproxen' }] },
    ]);
  });

  it.each([
    ['an amount', aspirinPlate.samples],
    ['no amount', { 'p:A1': { drug: { valueId: 'aspirin' } } }],
  ])(
    'leaves the material’s name alone when its box is emptied and something else typed, with %s',
    (_, samples) => {
      openPlateMap({ ...aspirinPlate, samples }, addAspirinMaterial);
      openEditorOnA1();
      typeOver(boxes()[0], '');
      typeLetters('DMSO');
      press('Escape');
      expect(nameOn('A1', 'drug')).toBe('DMSO');
      expect(useWorkbenchStore.getState().protocol.materials.items[0].name).toBe('Aspirin');
    }
  );

  it('takes the cursor to the line that already has the name typed, in its own place', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [CELLS, DRUG],
      samples: {
        'p:A1': { drug: { valueId: 'aspirin' } },
        'p:B1': { cells: { valueId: 'raji' } },
      },
    });
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Add line' }));
    act(() => boxes().at(-1)!.focus());
    typeLetters('Raji');
    expect(nameOn('A1', 'cells')).toBe('Raji');
    expect(boxes().map(box => box.value)).toEqual(['Raji', 'Aspirin']);
    expect(boxes()[0]).toHaveFocus();
    typeLetters(' WT');
    expect(nameOn('A1', 'cells')).toBe('Raji WT');
    expect(boxes().map(box => box.value)).toEqual(['Raji WT', 'Aspirin']);
  });

  it('leaves the cursor where it went when leaving a box turns its name into one another line has', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [
        ...aspirinPlate.lines!,
        {
          id: 'cytokine',
          name: 'Cytokine',
          role: 'auto',
          values: [{ id: 'ifng', text: 'IFN-γ' }],
        },
      ],
      samples: { ...aspirinPlate.samples, 'p:B1': { cytokine: { valueId: 'ifng' } } },
    });
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Add line' }));
    act(() => boxes().at(-1)!.focus());
    typeLetters('IFN-gamma');
    const aspirin = boxes()[0];
    act(() => aspirin.focus());
    expect(nameOn('A1', 'cytokine')).toBe('IFN-γ');
    expect(aspirin).toHaveFocus();
  });

  it('puts what is typed onto empty wells in the box on top, as Enter does', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [CELLS, DRUG],
      samples: {
        'p:B1': { cells: { valueId: 'raji' } },
        'p:B2': { drug: { valueId: 'aspirin' } },
      },
    });
    openEditorOnA1();
    press('Escape');
    fireEvent.keyDown(grid(), { key: 'R' });
    expect(boxes().map(box => box.value)).toEqual(['R']);
    expect(boxes()[0]).toHaveFocus();
    typeLetters('aji');
    expect(nameOn('A1', 'cells')).toBe('Raji');
    expect(boxes().map(box => box.value)).toEqual(['Raji']);
    expect(boxes()[0]).toHaveFocus();
  });

  describe('the lines of the selected wells', () => {
    const cellsAboveDrug = (samples: PlateMap['samples']) =>
      openPlateMap({ ...aspirinPlate, lines: [CELLS, DRUG], samples });
    const placeholders = () => boxes().map(box => box.placeholder);
    const removeButtons = () =>
      within(editor()!).queryAllByRole('button', { name: /^Remove this line/ });

    it('are the only ones listed, with the cursor on the first', () => {
      cellsAboveDrug({
        'p:A1': { drug: { valueId: 'aspirin' } },
        'p:B1': { cells: { valueId: 'raji' } },
      });
      openEditorOnA1();
      expect(boxes().map(box => box.value)).toEqual(['Aspirin']);
      expect(boxes()[0]).toHaveFocus();
    });

    it('say how many of the selected wells hold a line only some of them have', () => {
      cellsAboveDrug({
        'p:A1': { drug: { valueId: 'aspirin' }, cells: { valueId: 'raji' } },
        'p:B1': { cells: { valueId: 'raji' } },
      });
      openEditorOnA1();
      press('Escape');
      press('ArrowDown', { shiftKey: true });
      press('Enter');
      expect(boxes().map(box => box.value)).toEqual(['Raji', 'Aspirin']);
      expect(within(editor()!).getByText('in 1 of 2 wells')).toBeInTheDocument();
      expect(within(editor()!).getAllByText(/^in \d+ of \d+ wells$/)).toHaveLength(1);
    });

    it('lose the row of a line taken off them', () => {
      cellsAboveDrug({
        'p:A1': { drug: { valueId: 'aspirin' }, cells: { valueId: 'raji' } },
        'p:B1': { cells: { valueId: 'raji' } },
      });
      openEditorOnA1();
      fireEvent.click(removeButtons()[0]);
      expect(plate().samples['p:A1']).toEqual({ drug: { valueId: 'aspirin' } });
      expect(boxes().map(box => box.value)).toEqual(['Aspirin']);
    });

    it('leave the box for a new line on top once the wells are cleared', () => {
      cellsAboveDrug({
        'p:A1': { drug: { valueId: 'aspirin' } },
        'p:B1': { cells: { valueId: 'raji' } },
      });
      fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Clear' }));
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Clear' })
      );
      expect(placeholders()).toEqual(["What's in this well"]);
    });

    it('drop a line being added once the wells are cleared', () => {
      cellsAboveDrug({ 'p:A1': { drug: { valueId: 'aspirin' } } });
      fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Add line' }));
      fireEvent.click(within(editor()!).getByRole('button', { name: 'Name this line' }));
      const name = screen.getByRole('textbox', { name: 'Line name' });
      fireEvent.change(name, { target: { value: 'Dose' } });
      fireEvent.keyDown(name, { key: 'Enter' });
      fireEvent.click(within(editor()!).getByRole('button', { name: 'Clear' }));
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Clear' })
      );
      expect(within(editor()!).queryByRole('button', { name: 'Dose' })).toBeNull();
      expect(placeholders()).toEqual(["What's in this well"]);
    });
  });
});

describe('two drugs in one well', () => {
  const twoDrugs: Partial<PlateMap> = {
    plates: [{ id: 'p', labware: '96', name: '' }],
    lines: [
      { id: 'a', name: '', role: 'fill', values: [{ id: 'drugA', text: 'Drug A' }] },
      { id: 'b', name: '', role: 'fill', values: [{ id: 'drugB', text: 'Drug B' }] },
    ],
    samples: {
      'p:A1': { a: { valueId: 'drugA' }, b: { valueId: 'drugB' } },
      'p:A2': { a: { valueId: 'drugA' } },
    },
  };
  const well = (key: string) =>
    within(grid())
      .getAllByRole('gridcell')
      .find(cell => cell.dataset['wellKey'] === key)!;
  const parts = (key: string) => [...well(key).querySelectorAll<HTMLElement>('span.inset-0 > i')];

  it('splits the well side by side, a part for each, and prints nothing in it', () => {
    openPlateMap(twoDrugs);
    expect(parts('p:A1')).toHaveLength(2);
    expect(new Set(parts('p:A1').map(part => part.style.backgroundColor)).size).toBe(2);
    expect(well('p:A1')).not.toHaveTextContent(/Drug/);
  });

  it('keeps a part for a line with no name, so the well still splits and prints nothing', () => {
    openPlateMap({
      ...twoDrugs,
      lines: [twoDrugs.lines![0], { id: 'b', name: '', role: 'fill', values: [] }],
      samples: {
        'p:A1': { a: { valueId: 'drugA' }, b: { amount: '10', unit: 'µM' } },
        'p:A2': { a: { valueId: 'drugA' } },
      },
    });
    expect(parts('p:A1')).toHaveLength(2);
    expect(parts('p:A1')[1].style.backgroundColor).toBe('');
    expect(well('p:A1')).not.toHaveTextContent(/Drug|µM/);
  });

  it('fills a well holding one of them whole, with its name', () => {
    openPlateMap(twoDrugs);
    expect(parts('p:A2')).toHaveLength(0);
    expect(well('p:A2')).toHaveTextContent('Drug A');
  });
});

describe('a control', () => {
  const drugFill: Partial<PlateMap> = {
    plates: [{ id: 'p', labware: '96', name: '' }],
    lines: [
      { id: 'drug', name: 'Drug', role: 'fill', values: [{ id: 'aspirin', text: 'Aspirin' }] },
    ],
    samples: { 'p:A1': { drug: { valueId: 'aspirin' } }, 'p:B1': { drug: { valueId: 'aspirin' } } },
  };
  const controlBox = () => within(editor()!).getByRole('textbox', { name: 'Control name' });
  const nameControl = (name: string) => {
    act(() => controlBox().focus());
    fireEvent.change(controlBox(), { target: { value: name } });
  };
  const saved = () => useWorkbenchStore.getState().protocol;
  const wellA1 = () =>
    within(grid())
      .getAllByRole('gridcell')
      .find(cell => cell.dataset['wellKey'] === 'p:A1')!;

  afterEach(() => useLabMemoryStore.setState({ memory: EMPTY_LAB_MEMORY }));

  it('is named in the Control field, fills its wells with its color and is listed under Controls', () => {
    openPlateMap(drugFill);
    openEditorOnA1();
    nameControl('Unstimulated');
    const [control] = saved().controls;
    expect(control).toMatchObject({ name: 'Unstimulated' });
    expect(saved().plateMaps[0].control).toEqual({ 'p:A1': control.id });
    expect(screen.queryByText(/is a control/)).toBeNull();
    expect(wellA1().style.backgroundColor).toContain('rgb(146, 191, 134)');
    expect(screen.getByText('Controls')).toBeInTheDocument();
    expect(within(legendBlock('Unstimulated')).getByText('1')).toBeInTheDocument();
  });

  it('labels its wells with its name instead of what they hold, where wells are roomy', () => {
    cardWidth.mockReturnValue(1600);
    openPlateMap(drugFill);
    expect(wellA1()).toHaveTextContent('Aspirin');
    openEditorOnA1();
    nameControl('Unstimulated');
    expect(wellA1()).toHaveTextContent('Unstimulated');
    expect(wellA1()).not.toHaveTextContent('Aspirin');
  });

  it('labels its wells once beside the plate where wells are small, leaving them empty', () => {
    openPlateMap(drugFill);
    openEditorOnA1();
    nameControl('Unstimulated');
    expect(wellA1()).toHaveTextContent(/^$/);
    const plateLabels = [...document.querySelectorAll('svg text')].map(label => label.textContent);
    expect(plateLabels).toContain('Unstimulated');
  });

  it('labels a tube with its name instead of what it holds', () => {
    openPlateMap(
      {
        ...tubesAndFlask,
        lines: drugFill.lines,
        samples: { 'tubes#0:1': { drug: { valueId: 'aspirin' } } },
        control: { 'tubes#0:1': 'vehicle' },
      },
      draft => {
        draft.controls = [{ id: 'vehicle', name: 'Vehicle', color: '#62b8b0' }];
      }
    );
    const tube = within(grid())
      .getAllByRole('gridcell')
      .find(cell => cell.dataset['wellKey'] === 'tubes#0:1')!;
    expect(tube).toHaveTextContent('Vehicle');
    expect(tube).not.toHaveTextContent('Aspirin');
  });

  it('is remembered for later protocols once its box is left', () => {
    openPlateMap(drugFill);
    openEditorOnA1();
    nameControl('Unstimulated');
    expect(useLabMemoryStore.getState().memory.controlNames).toEqual({});
    fireEvent.blur(controlBox());
    expect(useLabMemoryStore.getState().memory.controlNames).toEqual({
      unstimulated: 'Unstimulated',
    });
  });

  it('stops being one when cleared, and is forgotten once no well uses it', () => {
    openPlateMap(drugFill);
    openEditorOnA1();
    nameControl('Unstimulated');
    fireEvent.click(within(editor()!).getByRole('button', { name: 'Clear the control' }));
    expect(saved().plateMaps[0].control).toEqual({});
    expect(saved().controls).toEqual([]);
    expect(screen.queryByText('Controls')).not.toBeInTheDocument();
  });

  it('offers names on this plate and used before, and only a pick applies one', () => {
    useLabMemoryStore.setState({
      memory: { ...EMPTY_LAB_MEMORY, controlNames: { nodrug: 'No drug' } },
    });
    openPlateMap({ ...drugFill, control: { 'p:B1': 'vehicle' } }, draft => {
      draft.controls = [{ id: 'vehicle', name: 'Vehicle', color: '#62b8b0' }];
    });
    openEditorOnA1();
    act(() => controlBox().focus());
    expect(
      within(editor()!).getByRole('button', { name: 'Vehicle on this plate' })
    ).toBeInTheDocument();
    expect(saved().plateMaps[0].control['p:A1']).toBeUndefined();
    fireEvent.click(within(editor()!).getByRole('button', { name: 'No drug used before' }));
    expect(saved().plateMaps[0].control['p:A1']).toBe(
      saved().controls.find(control => control.name === 'No drug')?.id
    );
  });
});

describe('one name at several amounts', () => {
  const raji = (amount: string) => ({ valueId: 'raji', amount, unit: 'cells' });
  const CELLS = {
    id: 'cells',
    name: 'Cells',
    role: 'auto' as const,
    values: [{ id: 'raji', text: 'Raji' }],
  };
  const samples = {
    'p:A1': { cells: raji('2e4') },
    'p:A2': { cells: raji('2e4') },
    'p:A3': { cells: raji('8e4') },
  };
  const amountLines = () =>
    within(legendBlock('Raji'))
      .getAllByText(/E\+4 cells$/)
      .map(amount => [
        amount.textContent,
        amount.nextElementSibling?.textContent,
        !!amount.querySelector('i'),
      ]);

  it.each(['auto', 'band'] as const)(
    'lists its amounts high to low under its name, with the wells of each (role %s)',
    role => {
      openPlateMap({ ...aspirinPlate, lines: [{ ...CELLS, role }], samples });
      expect(amountLines()).toEqual([
        ['8.00E+4 cells', '1', true],
        ['2.00E+4 cells', '2', true],
      ]);
      expect(screen.getByText('brighter → darker = higher → lower')).toBeInTheDocument();
    }
  );

  it('says its one amount under the plain name', () => {
    openPlateMap({
      ...aspirinPlate,
      lines: [CELLS],
      samples: { 'p:A1': { cells: raji('2e4') }, 'p:A2': { cells: { valueId: 'raji' } } },
    });
    expect(screen.getByRole('button', { name: 'Raji' })).toBeInTheDocument();
    expect(within(legend()).getByText('2.00E+4 cells')).toBeInTheDocument();
    expect(screen.queryByText('brighter → darker = higher → lower')).toBeNull();
  });
});

describe('a well holding what a control holds', () => {
  const raji = { valueId: 'raji' };
  const twoPlates: Partial<PlateMap> = {
    plates: [
      { id: 'p', labware: '96', name: '' },
      { id: 'q', labware: '96', name: 'Second' },
    ],
    lines: [
      { id: 'drug', name: '', role: 'fill', values: [{ id: 'aspirin', text: 'Aspirin' }] },
      { id: 'cells', name: '', role: 'band', values: [{ id: 'raji', text: 'Raji' }] },
    ],
    samples: { 'p:A1': { drug: { valueId: 'aspirin' }, cells: raji }, 'p:A2': { cells: raji } },
    control: { 'p:A2': 'untreated' },
  };
  const withUntreated = (draft: Protocol) => {
    draft.controls.push({ id: 'untreated', name: 'Untreated', color: '#62b8b0' });
  };

  it('closes the well editor when Select it picks other wells', () => {
    openPlateMap(
      { ...twoPlates, samples: { ...twoPlates.samples, 'p:A3': { cells: raji } } },
      withUntreated
    );
    openEditorOnA1();
    fireEvent.click(screen.getByRole('button', { name: 'Select it' }));
    expect(editor()).toBeNull();
    expect(selectedWells()).toEqual(['p:A3']);
  });

  it('is selected by Select it under Controls', () => {
    openPlateMap(
      { ...twoPlates, samples: { ...twoPlates.samples, 'p:A3': { cells: raji } } },
      withUntreated
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select it' }));
    expect(selectedWells()).toEqual(['p:A3']);
  });

  it('is selected on its own plate when another plate is shown', () => {
    openPlateMap(
      { ...twoPlates, samples: { ...twoPlates.samples, 'q:B2': { cells: raji } } },
      withUntreated
    );
    expect(
      screen.getByText(/^1 well on Second holds what Untreated wells hold/)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Select it' }));
    expect(selectedWells()).toEqual(['q:B2']);
    expect(within(grid()).getAllByRole('gridcell')[0].dataset['wellKey']).toBe('q:A1');
  });
});

describe('a block of names always in the same wells', () => {
  it('lets each name be recolored, however its wells show it', () => {
    const both = { drug: { valueId: 'aspirin' }, stim: { valueId: 'cpi' } };
    openPlateMap({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [
        { id: 'drug', name: '', role: 'fill', values: [{ id: 'aspirin', text: 'Aspirin' }] },
        { id: 'stim', name: '', role: 'band', values: [{ id: 'cpi', text: 'CPI' }] },
      ],
      samples: { 'p:A1': both, 'p:A2': both },
    });
    const block = within(legend()).getByRole('group', { name: 'Aspirin + CPI' });
    expect(within(block).getAllByRole('button', { name: /^Change the color of/ })).toHaveLength(2);
  });
});

describe('a unit left out', () => {
  const noUnit = () => within(editor()!).queryByText('no unit');
  const withRaji = (draft: Protocol) => {
    const raji = materialFromGuess(
      { group: 'bio', type: 'Cell line', name: 'Raji', values: {}, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
    draft.materials.items.push({ ...raji, id: 'raji-material' });
  };

  it('is marked on a bare amount, and not once the amount has a unit', () => {
    openPlateMap({
      ...aspirinPlate,
      samples: { 'p:A1': { drug: { valueId: 'aspirin', amount: '5' } } },
    });
    openEditorOnA1();
    expect(noUnit()).toBeInTheDocument();
    cleanup();
    openPlateMap(aspirinPlate);
    openEditorOnA1();
    expect(noUnit()).toBeNull();
  });

  it('is marked on a dilution with none', () => {
    openPlateMap(
      {
        ...aspirinPlate,
        samples: { 'p:A1': { drug: { valueId: 'aspirin', seriesId: 's', seriesPoint: 0 } } },
      },
      draft => {
        draft.series['s'] = { top: '10', unit: '', dilutionFactor: '3' };
      }
    );
    openEditorOnA1();
    expect(noUnit()).toBeInTheDocument();
  });

  it('is not marked on cells, whose bare numbers count as cells', () => {
    openPlateMap(
      {
        ...aspirinPlate,
        lines: [
          { id: 'cells', name: 'Cells', role: 'auto', values: [{ id: 'raji', text: 'Raji' }] },
        ],
        samples: { 'p:A1': { cells: { valueId: 'raji', amount: '20000' } } },
      },
      withRaji
    );
    openEditorOnA1();
    expect(noUnit()).toBeNull();
  });
});

describe('pressing a column or row header', () => {
  it('keeps the keyboard on the wells, so what is typed next goes into them', () => {
    openPlateMap(aspirinPlate);
    const header = screen.getByRole('button', { name: 'Select column 3' });
    const pressHeader = createEvent.pointerDown(header);
    Object.defineProperty(pressHeader, 'button', { value: 0 });
    expect(fireEvent(header, pressHeader)).toBe(false);
    expect(grid()).toHaveFocus();
  });
});

describe('leaving the well editor', () => {
  it('goes back to the wells it was opened on when Escape closes it', () => {
    openPlateMap(aspirinPlate);
    openEditorOnA1();
    expect(grid()).not.toHaveFocus();
    press('Escape');
    expect(editor()).not.toBeInTheDocument();
    expect(grid()).toHaveFocus();
    expect(selectedWells()).toEqual(['p:A1']);
    press('ArrowRight');
    expect(selectedWells()).toEqual(['p:A2']);
  });

  it('goes back to the wells when Done closes it', () => {
    openPlateMap(aspirinPlate);
    const done = within(openEditorOnA1()).getByRole('button', { name: 'Done' });
    act(() => done.focus());
    fireEvent.click(done);
    expect(editor()).not.toBeInTheDocument();
    expect(grid()).toHaveFocus();
  });

  it('keeps a line name still being typed when a click on another card closes it', () => {
    openPlateMap(aspirinPlate);
    fireEvent.click(within(openEditorOnA1()).getByRole('button', { name: 'Drug' }));
    const name = screen.getByRole('textbox', { name: 'Line name' });
    fireEvent.change(name, { target: { value: 'Treatment' } });
    fireEvent.pointerDown(screen.getByText('Another card'));
    expect(editor()).not.toBeInTheDocument();
    expect(useWorkbenchStore.getState().protocol.plateMaps[0].lines[0].name).toBe('Treatment');
  });
});

describe('selecting labware from the keyboard', () => {
  it('moves through tubes and flasks and opens the editor on the selected one', () => {
    openPlateMap(tubesAndFlask);
    focusWells();
    press('ArrowRight');
    expect(selectedWells()).toEqual(['tubes#0:1']);
    press('ArrowRight');
    expect(selectedWells()).toEqual(['tubes#1:1']);
    press('ArrowDown');
    expect(selectedWells()).toEqual(['flask#0:1']);
    press('Enter');
    expect(editor()).toBeInTheDocument();
  });
});

describe('the wells’ menu from the keyboard', () => {
  it('opens on the selected wells with Shift+F10 and closes the well editor', () => {
    openPlateMap(aspirinPlate);
    openEditorOnA1();
    focusWells();
    expect(press('F10', { shiftKey: true })).toBe(false);
    expect(editor()).not.toBeInTheDocument();
    expect(within(menu()!).getByRole('menuitem', { name: /Copy/ })).toBeInTheDocument();
    expect(selectedWells()).toEqual(['p:A1']);
  });

  it('opens with the Menu key, from a header too, and leaves a right-click between wells alone', () => {
    openPlateMap(aspirinPlate);
    focusWells();
    press('ArrowDown');
    expect(fireEvent.contextMenu(grid(), { button: 2 })).toBe(true);
    expect(menu()).not.toBeInTheDocument();
    const header = screen.getByRole('button', { name: 'Select column 1' });
    fireEvent.click(header);
    expect(fireEvent.contextMenu(header, { button: 0 })).toBe(false);
    expect(menu()).toBeInTheDocument();
    expect(selectedWells()).toHaveLength(8);
  });

  it('stays closed with nothing selected', () => {
    openPlateMap(aspirinPlate);
    focusWells();
    expect(press('F10', { shiftKey: true })).toBe(true);
    expect(menu()).not.toBeInTheDocument();
  });

  it('goes back to the wells when it closes', async () => {
    openPlateMap(aspirinPlate);
    focusWells();
    press('ArrowDown');
    press('F10', { shiftKey: true });
    await waitFor(() => expect(screen.getByRole('menuitem', { name: /Edit/ })).toHaveFocus());
    press('Escape');
    expect(grid()).toHaveFocus();
  });

  it('puts the cursor in the well editor when Edit is chosen', async () => {
    openPlateMap(aspirinPlate);
    focusWells();
    press('ArrowDown');
    press('F10', { shiftKey: true });
    const edit = screen.getByRole('menuitem', { name: /Edit/ });
    await waitFor(() => expect(edit).toHaveFocus());
    fireEvent.click(edit);
    expect(screen.getByRole('textbox', { name: 'What is in these wells' })).toHaveFocus();
  });
});

describe('the legend', () => {
  it('is left out while nothing is on the plate', () => {
    openPlateMap({ plates: [{ id: 'p', labware: '96', name: '' }] });
    expect(screen.queryByText(/Wells used/)).not.toBeInTheDocument();
  });

  it('is shown once a well holds something', () => {
    openPlateMap(aspirinPlate);
    expect(screen.getByText(/Wells used/)).toHaveTextContent('Wells used · 1');
  });
});

describe('a plate’s tab', () => {
  it('holds no controls of its own', () => {
    openPlateMap(aspirinPlate);
    const tab = screen.getByRole('tab', { name: 'Plate 1' });
    expect(within(tab).queryAllByRole('button')).toEqual([]);
    expect(screen.getByRole('button', { name: 'Plate size' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove this plate map' })).toBeInTheDocument();
  });

  it('gets focus back once its rename is finished', () => {
    openPlateMap(aspirinPlate);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Plate 1' }), { key: 'F2' });
    const box = screen.getByRole('textbox', { name: 'Tab name' });
    fireEvent.change(box, { target: { value: 'Day 3' } });
    const enter = createEvent.keyDown(box, { key: 'Enter' });
    fireEvent(box, enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(screen.getByRole('tab', { name: 'Day 3' })).toHaveFocus();
  });

  it('renames in the outlined box page tabs use, which grows with the name', () => {
    openPlateMap(aspirinPlate);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Plate 1' }), { key: 'F2' });
    const box = screen.getByRole('textbox', { name: 'Tab name' });
    expect(box).toHaveClass('inline-edit-field');
    expect(box).toHaveAttribute('placeholder', 'Plate 1');
    const widthForPlaceholder = box.style.width;
    fireEvent.change(box, { target: { value: 'Day 3 restimulation' } });
    expect(box.style.width).not.toBe(widthForPlaceholder);
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.getByRole('tab', { name: 'Plate 1' })).toHaveFocus();
  });
});

describe('the labware list', () => {
  const openLabware = () => {
    openPlateMap(aspirinPlate);
    fireEvent.click(screen.getByRole('button', { name: 'Add labware' }));
    return screen.getByRole('textbox', { name: 'Find labware' });
  };

  it('goes back to its button on Escape', () => {
    openLabware();
    press('Escape');
    expect(screen.queryByRole('dialog', { name: 'Add or remove labware' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add labware' })).toHaveFocus();
  });

  it('still drops a count being typed when Escape closes it', () => {
    openLabware();
    const count = screen.getByRole('textbox', { name: 'Count of 96-well plate' });
    act(() => count.focus());
    fireEvent.change(count, { target: { value: '3' } });
    press('Escape');
    expect(screen.getByRole('button', { name: 'Add labware' })).toHaveFocus();
    expect(useWorkbenchStore.getState().protocol.plateMaps[0].plates).toHaveLength(1);
  });
});

describe('duplicating a plate', () => {
  it('goes back to its button when Escape closes the choices', async () => {
    openPlateMap(aspirinPlate);
    const duplicate = screen.getByRole('button', { name: 'Duplicate' });
    fireEvent.click(duplicate);
    await waitFor(() => expect(screen.getAllByRole('menuitem')[0]).toHaveFocus());
    press('Escape');
    expect(duplicate).toHaveFocus();
  });
});

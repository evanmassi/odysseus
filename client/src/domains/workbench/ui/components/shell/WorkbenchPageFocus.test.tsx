import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { produce } from 'immer';

import { useAuthStore } from '@domains/authentication';
import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { openCard } from '../../../utils/cards/createCard';
import { BUILT_IN_CYTOMETERS } from '../../../utils/flowCytometry/cytometerCatalog';
import { KITS_GROUP, RECIPE_FIELD } from '../../../utils/materials/materialCatalog';
import { newPlateMap } from '../../../utils/plateMap/plateMapEdits';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { WorkbenchPage } from './WorkbenchPage';

import type { MaterialItem, Protocol, PublicUserData } from '@odysseus/shared-schemas';

vi.mock('../../../services/ReferenceListService', () => ({
  ReferenceListService: { lookup: () => Promise.resolve([]) },
}));

const ana: PublicUserData = {
  id: 'ana',
  username: 'ana',
  role: 'user',
  createdAt: new Date(0),
  lastActivity: new Date(0),
  status: 'approved',
  isDemo: false,
};

const { getState } = useWorkbenchStore;

beforeAll(() => {
  Element.prototype.animate = vi.fn();
});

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

const kit = (id: string, name: string) =>
  material(id, name, { group: KITS_GROUP, type: 'Assay kit' });

const lots = (...names: string[]) => ({
  instances: {
    label: 'Lots',
    shownFields: [],
    customFields: [],
    rows: names.map(name => ({ id: `lot ${name}`, name, values: {}, units: {} })),
  },
});

async function openPage(fill: (draft: Protocol, pageId: string) => void) {
  const protocol = produce(blankProtocol(), draft => {
    draft.cards = [];
    fill(draft, draft.pages[0].id);
  });
  useAuthStore.setState({ user: ana, isAuthenticated: true });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RestingTooltipProvider>
        <WorkbenchPage />
      </RestingTooltipProvider>
    </QueryClientProvider>
  );
  await screen.findAllByRole('button', { name: /open/i });
  act(() => getState().openProtocol(protocol, 'focus.json'));
}

const openMaterials = (...items: MaterialItem[]) =>
  openPage((draft, pageId) => {
    draft.materials.items.push(...items);
    const card = openCard(draft, { type: 'materials' }, pageId);
    if (card.type === 'materials') card.isSetAsideOpen = true;
  });

const itemOf = (id: string) => getState().protocol.materials.items.find(item => item.id === id);

const button = (name: string | RegExp) => screen.getByRole('button', { name });

function press(target: HTMLElement) {
  act(() => target.focus());
  fireEvent.click(target);
}

const key = (name: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key: name });

const walk = (...keys: string[]) =>
  keys.map(name => {
    key(`Arrow${name}`);
    const focused = document.activeElement;
    return focused?.getAttribute('aria-label') ?? focused?.textContent;
  });

const landsOn = (target: () => HTMLElement) =>
  waitFor(() => expect(target()).toHaveFocus(), { timeout: 2000 });

const itemAround = (element: HTMLElement) => {
  const item = element.closest<HTMLElement>('[data-focus-item]');
  if (!item) throw new Error('not in an item');
  return item;
};

const rowOf = (text: string) => {
  const row = screen.getByText(text).closest('tr');
  if (!row) throw new Error(`no row for ${text}`);
  return row;
};

const confirmInDialog = async () => {
  const dialog = await screen.findByRole('alertdialog');
  press(within(dialog).getByRole('button', { name: 'Remove' }));
};

const undo = () =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'z', ctrlKey: true });

describe('Values', () => {
  beforeEach(() =>
    openPage((draft, pageId) => {
      draft.values.rows.push(
        { id: 'first', mixName: 'First mix' },
        { id: 'second', mixName: 'Second mix' }
      );
      draft.values.items.push(
        { id: 'a', name: 'Dose', value: '1', unit: 'µL', row: 'first' },
        { id: 'b', name: 'Spare', value: '2', unit: 'µL', row: 'first' },
        { id: 'c', name: 'Dose', value: '3', unit: 'µL', row: 'second' },
        { id: 'x', name: 'Loose', value: '7', unit: 'µL' },
        { id: 'y', name: 'Looser', value: '8', unit: 'µL' }
      );
      openCard(draft, { type: 'values' }, pageId);
    })
  );

  const removeIn = (text: string) =>
    press(within(rowOf(text)).getByRole('button', { name: 'Remove' }));

  it.each(['Enter', 'Escape'])('stays on the cell after %s', async name => {
    for (const shown of ['1 µL', '7 µL', /^Loose/, 'First mix', 'Dose']) {
      const [cell] = screen.getAllByRole('button', { name: shown });
      press(cell);
      expect(screen.queryAllByRole('button', { name: shown })).not.toContain(cell);
      expect(key(name)).toBe(false);
      expect(screen.getAllByRole('button', { name: shown })[0]).toHaveFocus();
    }
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('stays on the column after Escape in its fill box, and on its name once nothing is empty', () => {
    press(button('Fill the empty Spare'));
    key('Escape');
    expect(button('Fill the empty Spare')).toHaveFocus();
    press(button('Fill the empty Spare'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '9' } });
    key('Enter');
    expect(screen.queryByRole('button', { name: 'Fill the empty Spare' })).not.toBeInTheDocument();
    expect(button('Spare')).toHaveFocus();
  });

  it('is not pulled back by a click elsewhere', async () => {
    press(button('1 µL'));
    act(() => screen.getByRole('textbox', { name: 'Amount' }).blur());
    await waitFor(() => expect(button('1 µL')).toBeInTheDocument());
    await act(() => new Promise(resolve => setTimeout(resolve, 20)));
    expect(document.body).toHaveFocus();
  });

  it('follows a value to its new row', async () => {
    press(within(rowOf('Loose')).getByRole('button', { name: 'Move to…' }));
    const targets = await screen.findAllByRole('menuitem');
    await landsOn(() => targets[0]);
    fireEvent.click(targets[1]);
    expect(getState().protocol.values.items.find(item => item.id === 'x')).toMatchObject({
      row: 'second',
    });
    await landsOn(() => button('7 µL'));
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('lands on the next loose value, then on the one before, and Ctrl+Z brings it back', async () => {
    removeIn('Loose');
    await landsOn(() => button(/^Looser/));
    undo();
    await waitFor(() => expect(button('7 µL')).toBeInTheDocument());
    removeIn('Looser');
    await landsOn(() => button(/^Looseunused$|^Loose/));
  });

  it('lands on the next value of the row, then on the row', async () => {
    press(button('1 µL'));
    press(button('Remove this value'));
    await landsOn(() => button('2 µL'));
    press(button('2 µL'));
    press(button('Remove this value'));
    await landsOn(() => button('First mix'));
  });

  it('moves between cells with the arrows, through the empty ones and on to the loose values', () => {
    act(() => button('1 µL').focus());
    expect(walk('Down', 'Right', 'Up', 'Left', 'Left', 'Left', 'Up')).toEqual([
      '3 µL',
      'Add Spare for Second mix',
      '2 µL',
      '1 µL',
      'First mix',
      'First mix',
      'First mix',
    ]);
    expect(walk('Down', 'Down', 'Right', 'Down', 'Down')).toEqual([
      'Second mix',
      'Looseunused',
      '7 µL',
      '8 µL',
      '8 µL',
    ]);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('leaves the arrows to an open cell, and takes them again once it is closed', () => {
    press(button('1 µL'));
    const box = screen.getByRole('textbox', { name: 'Amount' });
    expect(key('ArrowDown')).toBe(true);
    expect(box).toHaveFocus();
    act(() => button('Remove this value').focus());
    expect(key('ArrowRight')).toBe(true);
    act(() => box.focus());
    key('Enter');
    expect(walk('Right')).toEqual(['2 µL']);
  });

  it('goes back to the mix when Escape closes the box that adds to it', async () => {
    press(button('Add a value to Second mix'));
    key('Escape');
    await landsOn(() => button('Second mix'));
  });

  it('lands on the next mix', async () => {
    removeIn('First mix');
    await landsOn(() => button('Second mix'));
  });
});

describe('Materials', () => {
  const shownCell = (text: string) => {
    const cell = screen.getByText(text).closest<HTMLElement>('[role="button"]');
    if (!cell) throw new Error(`no cell for ${text}`);
    return cell;
  };
  const openCell = (text: string) => {
    act(() => shownCell(text).focus());
    expect(key('Enter')).toBe(false);
  };

  it.each(['Enter', 'Escape'])('stays on the cell after %s', async name => {
    await openMaterials(
      material('a', 'Drug A', { shownFields: ['catalog'], values: { catalog: 'D2650' } }),
      kit('k', 'Cell kit'),
      material('p', 'Wash buffer', { kitId: 'k', shownFields: ['lot'], values: { lot: 'L77' } })
    );
    for (const shown of ['Drug A', 'D2650', 'Cell kit', 'Wash buffer', 'L77']) {
      openCell(shown);
      expect(document.activeElement).toBeInstanceOf(HTMLInputElement);
      key(name);
      expect(shownCell(shown)).toHaveFocus();
    }
  });

  it('moves between cells with the arrows, through the parts of a kit', async () => {
    const catalog = (value: string) => ({ shownFields: ['catalog'], values: { catalog: value } });
    await openMaterials(
      material('a', 'Drug A', catalog('D2650')),
      { ...kit('k', 'Cell kit'), ...catalog('K100') },
      material('p', 'Wash buffer', { kitId: 'k', shownFields: ['lot'], values: { lot: 'L77' } }),
      { ...kit('l', 'Other kit'), ...catalog('K200') }
    );
    act(() => shownCell('K100').focus());
    expect(walk('Down', 'Down', 'Down', 'Up', 'Up')).toEqual([
      'Wash buffer',
      'K200',
      'K200',
      'Wash buffer',
      'K100',
    ]);
    act(() => shownCell('Drug A').focus());
    expect(walk('Up', 'Left', 'Right', 'Right', 'Right')).toEqual([
      'Drug A',
      'Drug A',
      'Drug or inhibitor',
      'D2650',
      'D2650',
    ]);
    key('Enter');
    expect(key('ArrowLeft')).toBe(true);
    expect(document.activeElement).toBeInstanceOf(HTMLInputElement);
  });

  it('stays on the recipe after Enter in an amount', async () => {
    await openMaterials(
      material('a', 'IL-6'),
      material('m', 'Cocktail', {
        shownFields: [RECIPE_FIELD],
        recipe: [{ id: 'r', materialId: 'a', amount: '5', unit: 'µg/mL' }],
      })
    );
    const recipe = within(rowOf('Cocktail')).getByText('IL-6');
    act(() => recipe.closest<HTMLElement>('[role="button"]')?.focus());
    key('Enter');
    act(() => screen.getByRole('textbox', { name: 'Amount of IL-6 in the mix' }).focus());
    key('Enter');
    expect(within(rowOf('Cocktail')).getByText('IL-6').closest('[role="button"]')).toHaveFocus();
  });

  it('stays on a newly picked type, or follows the material to its new group', async () => {
    await openMaterials(material('a', 'Drug A'), material('b', 'Drug B'));
    const pickType = async (name: RegExp) => {
      act(() => within(rowOf('Drug A')).getAllByRole('button')[1].focus());
      key('Enter');
      fireEvent.click(screen.getByRole('combobox', { name: 'Type' }));
      const [option] = await screen.findAllByRole('option', { name });
      fireEvent.click(option);
    };
    await pickType(/^Chemical$/);
    expect(itemOf('a')).toMatchObject({ group: 'chem', type: 'Chemical' });
    await landsOn(() => within(rowOf('Drug A')).getAllByRole('button')[1]);
    await pickType(/^Antibody/);
    expect(itemOf('a')?.group).not.toBe('chem');
    await landsOn(() => shownCell('Drug A'));
  });

  it('lands on the next material, on the one before, then on the card', async () => {
    await openMaterials(material('a', 'Drug A'), material('b', 'Drug B'), material('c', 'Drug C'));
    press(button('Remove Drug B'));
    await landsOn(() => shownCell('Drug C'));
    press(button('Remove Drug C'));
    await landsOn(() => shownCell('Drug A'));
    press(button('Remove Drug A'));
    await landsOn(() => button('Materials'));
  });

  it('lands on the next material when one is set aside', async () => {
    await openMaterials(material('a', 'Drug A'), material('b', 'Drug B'));
    press(button('Set aside Drug A'));
    await landsOn(() => shownCell('Drug B'));
  });

  it('skips the parts of a removed kit, through its dialog', async () => {
    await openMaterials(
      kit('k', 'Cell kit'),
      material('p', 'Wash buffer', { kitId: 'k' }),
      kit('l', 'Other kit')
    );
    press(button('Remove Cell kit'));
    await confirmInDialog();
    await landsOn(() => shownCell('Other kit'));
  });

  it('lands on the kit when its last part goes', async () => {
    await openMaterials(
      kit('k', 'Cell kit'),
      material('p', 'Wash buffer', { kitId: 'k' }),
      kit('l', 'Other kit')
    );
    press(button('Remove Wash buffer'));
    await landsOn(() => shownCell('Cell kit'));
  });

  it('lands on the row of the next lot, then on the material', async () => {
    await openMaterials(material('a', 'Drug A', lots('Lot 1', 'Lot 2')), material('b', 'Drug B'));
    press(button('Remove Lot 1'));
    await landsOn(() => itemAround(screen.getByDisplayValue('Lot 2')));
    undo();
    await waitFor(() => expect(button('Remove Lot 1')).toBeInTheDocument());
    press(button('Remove Lot 1'));
    press(button('Remove Lot 2'));
    await landsOn(() => button('Lots'));
    press(button('Remove the Lots list'));
    await landsOn(() => shownCell('Drug A'));
  });

  it('lands on the row of the next one set aside, pasted or mixed in', async () => {
    await openMaterials(
      material('a', 'Drug A', { isSetAside: true }),
      material('b', 'Drug B', { isSetAside: true }),
      material('m', 'Cocktail', {
        shownFields: [RECIPE_FIELD],
        recipe: [
          { id: 'r1', materialId: 'a', amount: '5', unit: 'µg/mL' },
          { id: 'r2', materialId: 'b', amount: '6', unit: 'µg/mL' },
        ],
      })
    );
    act(() =>
      within(rowOf('Cocktail'))
        .getByText(/Drug A/)
        .closest<HTMLElement>('[role="button"]')
        ?.focus()
    );
    key('Enter');
    press(button('Remove Drug A from the recipe'));
    await landsOn(() => itemAround(button('Remove Drug B from the recipe')));

    const [restore] = screen.getAllByRole('button', { name: 'Restore' });
    press(restore);
    await landsOn(() => itemAround(button('Restore')));

    fireEvent.paste(screen.getByPlaceholderText('e.g. RPMI 1640, or paste a list'), {
      clipboardData: { getData: () => 'Aspirin\nIbuprofen' },
    });
    press(button('Remove Aspirin from the list'));
    await landsOn(() => itemAround(button('Remove Ibuprofen from the list')));
  });

  it('follows a material into a kit', async () => {
    await openMaterials(
      material('a', 'Drug A'),
      material('b', 'Drug B', lots('Lot 1')),
      kit('k', 'Cell kit'),
      material('p', 'Wash buffer', { kitId: 'k' })
    );
    const moveTo = async (name: string, target: RegExp) => {
      fireEvent.click(
        screen.getByRole('combobox', { name: `Move ${name} to a kit or a material's list` })
      );
      const [option] = await screen.findAllByRole('option', { name: target });
      fireEvent.click(option);
    };
    await moveTo('Drug A', /^Cell kit/);
    expect(itemOf('a')?.kitId).toBe('k');
    await landsOn(() => shownCell('Drug A'));
  });

  it('follows a material into a list', async () => {
    await openMaterials(material('a', 'Drug A'), material('b', 'Drug B', lots('Lot 1')));
    fireEvent.click(
      screen.getByRole('combobox', { name: "Move Drug A to a kit or a material's list" })
    );
    fireEvent.click(await screen.findByRole('option', { name: /^Drug B/ }));
    await landsOn(() => itemAround(screen.getByDisplayValue('Drug A')));
  });

  it('follows a material into the lots of a part, or to its kit when the parts are folded', async () => {
    await openMaterials(
      material('a', 'Drug A'),
      material('b', 'Drug B'),
      kit('k', 'Cell kit'),
      material('p', 'Stain buffer', { kitId: 'k' })
    );
    const moveToLots = (name: string) => {
      const box = screen.getByRole('combobox', {
        name: `Move ${name} to a kit or a material's list`,
      });
      fireEvent.click(box);
      const choices = document.getElementById(box.getAttribute('aria-controls') ?? '');
      if (!choices) throw new Error('no choices');
      fireEvent.click(within(choices).getByRole('option', { name: 'Stain buffer · Lots' }));
    };
    moveToLots('Drug A');
    await landsOn(() => itemAround(screen.getByDisplayValue('Drug A')));
    press(button('Parts'));
    moveToLots('Drug B');
    expect(itemOf('p')?.instances?.rows.map(row => row.name)).toEqual(['Drug A', 'Drug B']);
    await landsOn(() => screen.getByRole('button', { name: 'Cell kit' }));
  });
});

describe('the other cards', () => {
  it('lands on the next dilution, then on the card', async () => {
    await openPage((draft, pageId) => {
      draft.materials.items.push(material('a', 'Drug A'), material('b', 'Drug B'));
      draft.series['s1'] = { top: '', unit: '', dilutionFactor: '', materialId: 'a' };
      draft.series['s2'] = { top: '', unit: '', dilutionFactor: '', materialId: 'b' };
      openCard(draft, { type: 'dilutions' }, pageId);
    });
    const sections = () => document.querySelectorAll<HTMLElement>('section[data-focus-item]');
    const [, second] = sections();
    press(within(sections()[0]).getByRole('button', { name: 'Remove' }));
    await confirmInDialog();
    await landsOn(() => second);
    expect(sections()).toHaveLength(1);
    press(within(second).getByRole('button', { name: 'Remove' }));
    await confirmInDialog();
    await landsOn(() => button('Dilutions'));
  });

  it('lands on the next calculation, and on the one just closed', async () => {
    await openPage((draft, pageId) => {
      for (const name of ['Total', 'Half', 'Third']) {
        draft.calculations.items.push({ id: name, name, formula: '2', unit: 'auto' });
      }
      openCard(draft, { type: 'calculations' }, pageId);
    });
    press(button('Edit Half'));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Formula' }), { key: 'Enter' });
    expect(button(/^Half/)).toHaveFocus();
    press(button('Edit Half'));
    press(button('Remove Half'));
    await landsOn(() => button(/^Third/));
  });

  it('lands on the next step', async () => {
    await openPage((draft, pageId) => {
      for (const text of ['Wash', 'Spin', 'Read']) {
        draft.pages[0].steps.push({ id: text, kind: 'step', level: 1, text, isMeanwhile: false });
      }
      openCard(draft, { type: 'procedure' }, pageId);
    });
    press(screen.getAllByRole('button', { name: 'More step actions' })[1]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    await landsOn(() => button('Read'));
  });

  it('lands on the next marker, stain and reagent', async () => {
    const [cytometer] = BUILT_IN_CYTOMETERS;
    const [first, second] = cytometer.lasers[0].detectors;
    const antibody = (id: string, name: string) =>
      material(id, name, { group: 'ab', type: 'Conjugated antibody' });
    await openPage((draft, pageId) => {
      draft.materials.items.push(
        antibody('cd4', 'CD4'),
        antibody('cd8', 'CD8'),
        ...['PE', 'APC'].map(conjugate =>
          material(conjugate, `SA-${conjugate}`, {
            group: 'ab',
            type: 'Secondary reagent',
            shownFields: ['conjugate'],
            values: { conjugate },
          })
        ),
        material('fc', 'Fc block'),
        material('bsa', 'BSA')
      );
      draft.flowCytometryPanels.push({
        id: 'panel',
        title: 'Flow cytometry',
        cytometer,
        markers: [
          { id: 'm1', materialId: 'cd4', detectorId: first.id, staining: 'Surface' },
          {
            id: 'm2',
            materialId: 'cd8',
            detectorId: second.id,
            staining: 'Surface',
            secondary: { materialId: 'PE', staining: 'Secondary' },
          },
        ],
        stains: [
          {
            id: 'full',
            name: 'Full stain',
            markerIds: ['m1', 'm2'],
            plus: [
              { id: 'p1', materialId: 'fc', staining: 'Surface' },
              { id: 'p2', materialId: 'bsa', staining: 'Surface' },
            ],
          },
          { id: 'none', name: 'Unstained', markerIds: [], plus: [] },
        ],
      });
      openCard(draft, { type: 'flowCytometryPanel', shows: 'panel' }, pageId);
    });
    press(button('Change the secondary of CD8'));
    key('Enter');
    fireEvent.click(await screen.findByRole('option', { name: /^No secondary/ }));
    await landsOn(() => itemAround(button('Remove CD8 from the panel')));
    press(button('Remove Fc block from Full stain'));
    await landsOn(() => itemAround(button('Remove BSA from Full stain')));
    press(button('Remove BSA from Full stain'));
    await landsOn(() => itemAround(button('Remove Full stain')));
    press(button('Remove Full stain'));
    await landsOn(() => itemAround(button('Remove Unstained')));
    press(button('Remove CD4 from the panel'));
    await landsOn(() => itemAround(button('Remove CD8 from the panel')));
  });

  describe('with wells and plates', () => {
    const cardWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get');
    beforeEach(() => {
      cardWidth.mockReturnValue(900);
      return openPage((draft, pageId) => {
        const held = (line: string) => ({ valueId: line, amount: '', unit: '' });
        draft.plateMaps.push({
          ...newPlateMap(),
          id: 'map',
          plates: ['p1', 'p2', 'p3'].map((id, at) => ({ id, labware: '96', name: `Day ${at}` })),
          lines: ['Drug', 'Cells', 'Medium'].map(name => ({
            id: name,
            name,
            role: 'auto',
            values: [{ id: name, text: `${name} here` }],
          })),
          samples: {
            'p1:A1': { Drug: held('Drug'), Cells: held('Cells'), Medium: held('Medium') },
          },
        });
        openCard(draft, { type: 'plateMap', shows: 'map' }, pageId);
      });
    });
    afterAll(() => cardWidth.mockRestore());

    it('lands on the next line of the well editor', async () => {
      fireEvent.doubleClick(within(screen.getByRole('grid')).getAllByRole('gridcell')[0]);
      const editor = screen.getByRole('dialog', { name: 'Edit A1' });
      press(within(editor).getAllByRole('button', { name: /^Remove this line/ })[1]);
      await landsOn(() => within(editor).getByRole('button', { name: 'Medium' }));
    });

    it('reaches a name and a count read from the plate, and leaves them again', async () => {
      act(() =>
        getState().updateProtocol(draft => {
          draft.values.items.push({ id: 'x', name: 'Loose', value: '7', unit: 'µL' });
          openCard(draft, { type: 'values' }, draft.pages[0].id);
        })
      );
      const loose = await screen.findByRole('button', { name: /^Loose/ });
      act(() => loose.focus());
      expect(walk('Up', 'Right')).toEqual(['Plate map', '1']);
      expect(document.activeElement).toBeInstanceOf(HTMLTableCellElement);
      expect(within(document.activeElement as HTMLElement).getByRole('button')).toBeDisabled();
      expect(walk('Right', 'Left', 'Down')).toEqual(['3', '1', loose.textContent]);
    });

    it('lands on the tab of the plate now open', async () => {
      press(screen.getByRole('tab', { name: /^Day 1/ }));
      press(button('Remove Day 1'));
      expect(getState().protocol.plateMaps[0].plates.map(plate => plate.id)).toEqual(['p1', 'p3']);
      await landsOn(() =>
        within(screen.getByRole('main')).getByRole('tab', { name: /^Day/, selected: true })
      );
    });
  });

  it('lands on the tab of the page now open', async () => {
    await openPage(draft => {
      draft.pages.push(
        { id: 'p2', name: 'Second', steps: [] },
        { id: 'p3', name: 'Third', steps: [] }
      );
    });
    press(screen.getByRole('tab', { name: 'Second' }));
    press(button('Remove the Second page'));
    await landsOn(() => screen.getByRole('tab', { selected: true }));
  });

  it('lands on the next card, then on the page', async () => {
    await openPage((draft, pageId) => {
      openCard(draft, { type: 'values' }, pageId);
      openCard(draft, { type: 'calculations' }, pageId);
    });
    press(screen.getAllByRole('button', { name: 'Close card' })[0]);
    await landsOn(() => button('Calculations'));
    press(button('Close card'));
    await landsOn(() => screen.getByRole('tab', { selected: true }));
  });

  it('goes back to the rail after a hidden note is removed from its menu', async () => {
    await openPage(draft => {
      draft.notes.push({ id: 'n', title: 'Old note', body: [] });
    });
    press(button(/^Notes/));
    press(await screen.findByRole('menuitem', { name: 'Remove Old note' }));
    await confirmInDialog();
    await landsOn(() => button(/^Notes/));
    expect(getState().protocol.notes).toEqual([]);
  });
});

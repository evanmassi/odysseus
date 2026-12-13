import { normalizePlateMap } from '@odysseus/shared-schemas';
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { produce } from 'immer';

import { CARD_ID_ATTRIBUTE } from '../../../../hooks/useShowCard';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { showPlateMap } from '../../../../utils/cards/createCard';
import { APP_ROOT_ID } from '../../../../utils/dom/appRoot';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchPlateMapCardPanel } from './WorkbenchPlateMapCardPanel';

import type { PlateMap, PlateMapCard } from '@odysseus/shared-schemas';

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

function openPlateMap(plateMap: Partial<PlateMap>) {
  const protocol = produce(blankProtocol(), draft => {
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

describe('naming a line in the well editor', () => {
  const nameLine = (from: HTMLElement, to: string) => {
    fireEvent.click(from);
    const box = screen.getByRole('textbox', { name: 'Line name' });
    fireEvent.change(box, { target: { value: to } });
    fireEvent.keyDown(box, { key: 'Enter' });
  };
  const lineNames = () =>
    within(editor()!).getAllByRole('button', { name: /^(Name this line|Dose|Cells)$/ });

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

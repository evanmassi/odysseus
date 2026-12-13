import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { showPlateMap } from '../../../../utils/cards/createCard';
import { PAIR_NOTATION } from '../../../../utils/formulas/quantities';
import { listsAnswered, lookUpListed } from '../../../../utils/materials/fixtures/listedNames';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';
import cytotox from '../../../../utils/protocolFile/fixtures/cytotox.json';
import { readProtocolFile } from '../../../../utils/protocolFile/protocolFile';

import { WorkbenchValuesPanel } from './WorkbenchValuesPanel';

vi.mock('../../../../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../../../../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

const { getState } = useWorkbenchStore;

const drugIn = (amount: string) => ({ l: { valueId: 'd', amount, unit: 'µM' } });

function openPlateWithDrug() {
  const protocol = blankProtocol();
  const plateMap = {
    ...newPlateMap(),
    plates: [{ id: 'p1', labware: '96' as const, name: '' }],
    lines: [{ id: 'l', name: '', role: 'auto' as const, values: [{ id: 'd', text: 'Drug' }] }],
    samples: { 'p1:A1': drugIn('5'), 'p1:A2': drugIn('5') },
  };
  protocol.plateMaps.push(plateMap);
  protocol.materials.items.push({
    id: 'm1',
    group: 'chem',
    type: 'Drug or inhibitor',
    name: 'Drug',
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  });
  const placement = { page: protocol.pages[0].id, x: 0, y: 30, w: 6, h: 6 };
  showPlateMap(protocol, plateMap.id, placement, 'assay');
  getState().openProtocol(protocol, 'plate.json');
}

const showValues = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RestingTooltipProvider>
        <WorkbenchValuesPanel />
      </RestingTooltipProvider>
    </QueryClientProvider>
  );

const amountBox = () => screen.getByRole('textbox', { name: 'Amount' });
const unitBox = () => screen.getByRole('combobox', { name: 'Amount, unit' });

function clearToRetype(shown: string) {
  fireEvent.click(screen.getByRole('button', { name: shown }));
  fireEvent.change(amountBox(), { target: { value: '' } });
  expect(amountBox()).toHaveFocus();
}

const wellAmounts = () =>
  Object.values(getState().protocol.plateMaps[0].samples).map(lines => lines['l']?.amount);

describe('a plate amount edited in Values', () => {
  beforeEach(openPlateWithDrug);

  it('stays open while it is cleared to retype, and writes the wells once it is left', async () => {
    showValues();
    clearToRetype('5 µM');
    fireEvent.change(amountBox(), { target: { value: '10' } });
    expect(wellAmounts()).toEqual(['5', '5']);
    fireEvent.blur(amountBox());
    await waitFor(() => expect(wellAmounts()).toEqual(['10', '10']));
    expect(screen.queryByRole('textbox', { name: 'Amount' })).not.toBeInTheDocument();
  });

  it('writes the wells on Enter', () => {
    showValues();
    fireEvent.click(screen.getByRole('button', { name: '5 µM' }));
    fireEvent.change(amountBox(), { target: { value: '20' } });
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(wellAmounts()).toEqual(['20', '20']);
  });

  it('writes the wells when the card goes away mid-edit', () => {
    const { unmount } = showValues();
    fireEvent.click(screen.getByRole('button', { name: '5 µM' }));
    fireEvent.change(amountBox(), { target: { value: '7' } });
    unmount();
    expect(wellAmounts()).toEqual(['7', '7']);
  });
});

describe('a dilution series edited in Values', () => {
  const series = () => getState().protocol.series['c61a7yx'];

  beforeEach(() =>
    getState().openProtocol(readProtocolFile(JSON.stringify(cytotox)), 'cytotox.json')
  );

  it('keeps the top open while it is cleared to retype', () => {
    showValues();
    clearToRetype('10 µM');
    fireEvent.change(amountBox(), { target: { value: '30' } });
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(series()).toMatchObject({ top: '30' });
  });

  it('keeps the dil. factor open while it is cleared to retype', () => {
    showValues();
    clearToRetype('1:3');
    fireEvent.change(amountBox(), { target: { value: '4' } });
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(series()).toMatchObject({ dilutionFactor: '4' });
  });

  it('writes the top on Tab and moves on to the dil. factor', () => {
    showValues();
    fireEvent.click(screen.getByRole('button', { name: '10 µM' }));
    fireEvent.change(amountBox(), { target: { value: '30' } });
    fireEvent.keyDown(unitBox(), { key: 'Tab' });
    expect(series()).toMatchObject({ top: '30' });
    expect(amountBox()).toHaveValue('3');
  });
});

describe('a number a dilution reads from Assay setup', () => {
  it('shows faded on the drug’s row, and becomes the drug’s own once typed over', async () => {
    openPlateWithDrug();
    act(() =>
      getState().updateProtocol(draft => {
        draft.values.items.push({ id: 'top', name: 'Top conc.', value: '300', unit: 'nM' });
        draft.series['s'] = { top: '', unit: '', dilutionFactor: '3', materialId: 'm1' };
      })
    );
    showValues();
    const row = screen.getByRole('row', { name: /^Drug / });
    fireEvent.click(within(row).getByRole('button', { name: '300 nM' }));
    expect(amountBox()).toHaveValue('');
    expect(amountBox()).toHaveAttribute('placeholder', '300');
    fireEvent.change(amountBox(), { target: { value: '50' } });
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(getState().protocol.series['s']).toMatchObject({ top: '50', unit: 'nM' });
    expect(getState().protocol.values.items).toMatchObject([{ id: 'top', value: '300' }]);
    await waitFor(() =>
      expect(within(row).getByRole('button', { name: '50 nM' })).toBeInTheDocument()
    );
  });
});

describe('a value read from the steps', () => {
  beforeEach(() => {
    lookUpListed.mockClear();
  });
  it('adds its material the way the lists say', async () => {
    getState().openProtocol(blankProtocol(), 'steps.json');
    showValues();
    act(() =>
      getState().updateProtocol(draft => {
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
    const row = screen.getByText('Ectoine vol./well').closest('tr');
    if (!row) throw new Error('no reading row');
    fireEvent.click(within(row).getByRole('button', { name: 'Add' }));
    const ectoine = getState().protocol.materials.items.find(item => item.name === 'Ectoine');
    expect([ectoine?.group, ectoine?.type]).toEqual(['chem', 'Chemical']);
  });
});

describe("a row's often-added values", () => {
  beforeEach(() =>
    getState().openProtocol(readProtocolFile(JSON.stringify(cytotox)), 'cytotox.json')
  );

  const offeredFor = (rowName: string) => {
    fireEvent.click(screen.getByRole('button', { name: `Add a value to ${rowName}` }));
    const offers = screen.getByText('Often added:');
    return within(offers)
      .getAllByRole('button')
      .map(button => button.textContent);
  };

  it('leave out what the row already shows, wherever it comes from', () => {
    showValues();
    expect(offeredFor('Compound X')).not.toContain('Points');
    expect(offeredFor('Raji-Luc')).not.toContain('Wells');
  });

  it("leave out a cell count the row's counts would keep out of sight", () => {
    showValues();
    expect(offeredFor('Raji-Luc')).not.toContain('Total cells');
  });
});

describe('a name the plate already supplies', () => {
  const material = (id: string, name: string, values: Record<string, string> = {}) => ({
    id,
    group: 'bio',
    type: 'Cell line',
    name,
    shownFields: Object.keys(values),
    values,
    units: {},
    customFields: [],
    fieldLabels: { passage: 'Wells' },
    isSetAside: false,
    recipe: [],
  });

  function openRajiInTwoWells(values: Record<string, string> = {}) {
    const protocol = blankProtocol();
    protocol.materials.items.push(material('raji', 'Raji', values), material('hela', 'HeLa'));
    protocol.plateMaps.push({
      ...newPlateMap(),
      plates: [{ id: 'p1', labware: '96' as const, name: '' }],
      lines: [{ id: 'l', name: '', role: 'auto' as const, values: [{ id: 'r', text: 'Raji' }] }],
      samples: { 'p1:A1': { l: { valueId: 'r' } }, 'p1:A2': { l: { valueId: 'r' } } },
    });
    getState().openProtocol(protocol, 'wells.json');
  }

  const typedNames = () =>
    getState().protocol.values.items.flatMap(item => ('name' in item ? [item.name] : []));
  const rajiAdder = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add a value to Raji' }));
    return screen.getByRole('textbox', { name: /^Add to Raji/ });
  };
  const addBar = () => screen.getByRole('textbox', { name: 'Add a value' });
  const typeAndEnter = (field: HTMLElement, text: string) => {
    fireEvent.change(field, { target: { value: text } });
    fireEvent.keyDown(field, { key: 'Enter' });
  };

  it('is not added from the row; the line stays with the reason', () => {
    openRajiInTwoWells();
    showValues();
    const field = rajiAdder();
    typeAndEnter(field, 'Wells 12');
    expect(typedNames()).toEqual([]);
    expect(field).toHaveValue('Wells 12');
    expect(screen.getByText(/Raji wells is already used/)).toBeInTheDocument();
  });

  it('is not added from the bar on top', () => {
    openRajiInTwoWells();
    showValues();
    typeAndEnter(addBar(), 'Raji wells 12');
    expect(typedNames()).toEqual([]);
    expect(addBar()).toHaveValue('Raji wells 12');
    typeAndEnter(addBar(), 'Raji spare wells 12');
    expect(typedNames()).toEqual(['Spare wells']);
    expect(addBar()).toHaveValue('');
  });

  it('is not offered as often added, even when several plates supply it', () => {
    openRajiInTwoWells();
    act(() =>
      getState().updateProtocol(draft => {
        const [plate] = draft.plateMaps;
        for (const lines of Object.values(plate.samples)) {
          Object.assign(lines['l'], { amount: '50', unit: 'µL' });
        }
        draft.plateMaps.push({ ...plate, id: 'second', title: 'Second' });
      })
    );
    showValues();
    rajiAdder();
    const offers = within(screen.getByText('Often added:'));
    expect(offers.queryByRole('button', { name: 'Vol./well' })).not.toBeInTheDocument();
    expect(offers.getByRole('button', { name: 'Cells/well' })).toBeInTheDocument();
  });

  it('waits in the field when it comes with a pasted list, which is added without it', () => {
    openRajiInTwoWells();
    showValues();
    const clipboardData = { getData: () => 'Wells 12\nVol./well 50 µL\nwells 14' };
    fireEvent.paste(rajiAdder(), { clipboardData });
    expect(typedNames()).toEqual(['Vol./well']);
    const field = screen.getByRole('textbox', { name: /^Add to Raji/ });
    expect(field).toHaveValue('Wells 12');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(field).toHaveValue('wells 14');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(field).toHaveValue('');
  });

  it('can be taken back from a number in Materials, which is shown beside it', () => {
    openRajiInTwoWells({ passage: '12' });
    showValues();
    const raji = () => within(screen.getByText('Raji').closest('tr') as HTMLElement);
    const tone = (shown: string) =>
      raji().getByRole('button', { name: shown }).closest('td')?.className;
    expect(tone('12')).not.toContain('text-danger-text');
    expect(tone('2')).toContain('text-danger-text');
    fireEvent.click(raji().getByRole('button', { name: '12' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove this value' }));
    expect(raji().queryByRole('button', { name: '12' })).not.toBeInTheDocument();
    expect(tone('2')).not.toContain('text-danger-text');
    expect(getState().protocol.materials.items[0].shownFields).toEqual([]);
  });
});

describe('a mix row edited from the keyboard', () => {
  beforeEach(() => {
    const protocol = blankProtocol();
    protocol.values.rows.push({ id: 'mix', mixName: 'Master mix' });
    protocol.values.items.push(
      { id: 'ratio', name: 'Dose', value: '10:1', unit: PAIR_NOTATION, row: 'mix' },
      { id: 'spare', name: 'Spare', value: '5', unit: 'µL', row: 'mix' },
      { id: 'loose', name: 'Loose', value: '7', unit: 'µL' }
    );
    getState().openProtocol(protocol, 'mix.json');
    showValues();
  });

  const movesOnByItself = (box: HTMLElement, shiftKey = false) =>
    fireEvent.keyDown(box, { key: 'Tab', shiftKey });
  const ratioBox = (part: 'first' | 'second') =>
    screen.getByRole('textbox', { name: `Amount, ${part} part` });
  const savedNames = () =>
    getState().protocol.values.items.flatMap(item => ('name' in item ? [item.name] : []));
  const columnNameBox = () => screen.getByRole('textbox', { name: 'Column name' });

  it('stops at both numbers of a ratio and at its unit before the next value', () => {
    fireEvent.click(screen.getByRole('button', { name: '10:1' }));
    expect(movesOnByItself(ratioBox('first'))).toBe(true);
    expect(movesOnByItself(ratioBox('second'))).toBe(true);
    expect(movesOnByItself(unitBox(), true)).toBe(true);
    expect(movesOnByItself(unitBox())).toBe(true);
    const remove = screen.getByRole('button', { name: 'Remove this value' });
    expect(movesOnByItself(remove)).toBe(false);
    expect(amountBox()).toHaveValue('5');
    expect(amountBox()).toHaveFocus();
    expect(movesOnByItself(amountBox(), true)).toBe(false);
    expect(ratioBox('first')).toHaveFocus();
  });

  it('opens the units with Enter instead of closing the box', () => {
    fireEvent.click(screen.getByRole('button', { name: '5 µL' }));
    fireEvent.keyDown(unitBox(), { key: 'Enter' });
    expect(unitBox()).toHaveAttribute('aria-expanded', 'true');
  });

  it('reaches the unit of a value with no row the same way', () => {
    fireEvent.click(screen.getByRole('button', { name: '7 µL' }));
    expect(movesOnByItself(amountBox())).toBe(true);
    fireEvent.keyDown(unitBox(), { key: 'Enter' });
    expect(unitBox()).toHaveAttribute('aria-expanded', 'true');
  });

  const typeInFillBox = (typed: string) => {
    act(() =>
      getState().updateProtocol(draft => {
        draft.values.rows.push({ id: 'other', mixName: 'Other mix' });
        draft.values.items.push({
          id: 'blank',
          name: 'Spare',
          value: '',
          unit: 'µL',
          row: 'other',
        });
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fill the empty Spare' }));
    fireEvent.change(amountBox(), { target: { value: typed } });
  };
  const filledSpare = () => {
    const spare = getState().protocol.values.items.find(item => item.id === 'blank');
    return spare && 'value' in spare ? spare.value : undefined;
  };

  it('opens the units with Enter instead of filling the column', () => {
    typeInFillBox('9');
    fireEvent.keyDown(unitBox(), { key: 'Enter' });
    expect(unitBox()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(screen.getByRole('button', { name: '9 µL' })).toBeInTheDocument();
  });

  it('fills the column when its box is left', async () => {
    typeInFillBox('9');
    fireEvent.blur(amountBox());
    await waitFor(() => expect(filledSpare()).toBe('9'));
    expect(screen.queryByText('Fill 1 empty')).not.toBeInTheDocument();
  });

  it('fills nothing after Escape', () => {
    typeInFillBox('9');
    fireEvent.keyDown(amountBox(), { key: 'Escape' });
    expect(screen.queryByText('Fill 1 empty')).not.toBeInTheDocument();
    expect(filledSpare()).toBe('');
  });

  it('keeps what can’t be read in its box instead of dropping it', async () => {
    typeInFillBox('9 or so');
    fireEvent.blur(amountBox());
    await act(() => new Promise(resolve => setTimeout(resolve, 10)));
    expect(amountBox()).toHaveValue('9 or so');
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(amountBox()).toHaveValue('9 or so');
    expect(filledSpare()).toBe('');
  });

  it('keeps one box for a column name from the first letter to the last', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Spare' }));
    const box = columnNameBox();
    fireEvent.change(box, { target: { value: 'Spare v' } });
    expect(columnNameBox()).toBe(box);
    fireEvent.change(box, { target: { value: 'Spare vol.' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(savedNames()).toEqual(['Dose', 'Spare vol.', 'Loose']);
    expect(screen.queryByRole('textbox', { name: 'Column name' })).not.toBeInTheDocument();
  });

  it('keeps the old column name when the box is left empty', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Spare' }));
    fireEvent.change(columnNameBox(), { target: { value: ' ' } });
    fireEvent.blur(columnNameBox());
    expect(savedNames()).toEqual(['Dose', 'Spare', 'Loose']);
  });
});

describe('moving through Values from the keyboard', () => {
  beforeEach(() => {
    const protocol = blankProtocol();
    protocol.values.rows.push(
      { id: 'first', mixName: 'First mix' },
      { id: 'second', mixName: 'Second mix' }
    );
    protocol.values.items.push(
      { id: 'a', name: 'Dose', value: '1', unit: 'µL', row: 'first' },
      { id: 'b', name: 'Spare', value: '2', unit: 'µL', row: 'first' },
      { id: 'c', name: 'Dose', value: '3', unit: 'µL', row: 'second' },
      { id: 'loose', name: 'Loose', value: '7', unit: 'µL' }
    );
    getState().openProtocol(protocol, 'rows.json');
    showValues();
  });

  const value = (shown: string | RegExp) => screen.getByRole('button', { name: shown });
  const removeButton = () => screen.getByRole('button', { name: 'Remove this value' });
  const tab = (from: HTMLElement, shiftKey = false) =>
    fireEvent.keyDown(from, { key: 'Tab', shiftKey });
  const pressOnFocused = (key: string) =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key });
  const savedIds = () => getState().protocol.values.items.map(item => item.id);

  it('goes from the last value of a row to the first of the next, and back', () => {
    fireEvent.click(value('2 µL'));
    expect(tab(removeButton())).toBe(false);
    expect(amountBox()).toHaveValue('3');
    expect(amountBox()).toHaveFocus();
    expect(tab(amountBox(), true)).toBe(false);
    expect(amountBox()).toHaveValue('2');
  });

  it('leaves the table from the last value of the last row, and from the first value', () => {
    fireEvent.click(value('3 µL'));
    expect(tab(removeButton())).toBe(true);
    fireEvent.click(value('1 µL'));
    expect(tab(amountBox(), true)).toBe(true);
  });

  it('leaves the values with no row from the last one', () => {
    fireEvent.click(value('7 µL'));
    expect(tab(unitBox())).toBe(true);
    expect(amountBox()).toHaveValue('7');
  });

  it('stops at the × after the unit, and lets Enter press it', () => {
    fireEvent.click(value('1 µL'));
    expect(tab(unitBox())).toBe(true);
    expect(removeButton().tabIndex).toBe(0);
    expect(fireEvent.keyDown(removeButton(), { key: 'Enter' })).toBe(true);
    fireEvent.click(removeButton());
    expect(savedIds()).not.toContain('a');
  });

  it.each(['1 µL', '7 µL', /^Loose/])('lets Enter open %s', shown => {
    expect(fireEvent.keyDown(value(shown), { key: 'Enter' })).toBe(true);
  });

  it.each(['Move to…', 'This is…'])(
    'goes back to %s when Escape closes its choices',
    async name => {
      const opener = value(name);
      fireEvent.click(opener);
      await waitFor(() => expect(screen.getAllByRole('menuitem')[0]).toHaveFocus());
      pressOnFocused('Escape');
      expect(opener).toHaveFocus();
    }
  );

  it('goes back to This is… once a kind is chosen, wherever the value is listed then', async () => {
    const choose = async (kind: RegExp) => {
      const opener = value('This is…');
      fireEvent.click(opener);
      await waitFor(() => expect(document.activeElement).toHaveRole('menuitem'));
      fireEvent.click(screen.getByRole('menuitem', { name: kind }));
      expect(value('This is…')).toHaveFocus();
      return value('This is…') === opener ? 'stayed' : 'moved';
    };
    expect(await choose(/^Total well vol/)).toBe('moved');
    expect(await choose(/^Round to/)).toBe('stayed');
    expect(await choose(/^None/)).toBe('moved');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});

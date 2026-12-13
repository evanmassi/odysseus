import { fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useFollowedNames } from '../../../../hooks/useFollowedNames';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { nameKey } from '../../../../utils/formulas/boardCalculation';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchCalculationWorkingChain } from './WorkbenchCalculationWorkingChain';

function Working({ name }: { name: string }) {
  const { followed, toggleFollowed } = useFollowedNames();
  const result = useWorkbenchStore(state => {
    const entry = state.board.names.get(nameKey(name));
    return entry && state.board.results.get(entry.id);
  });
  return (
    <WorkbenchCalculationWorkingChain
      name={name}
      result={result}
      shortName={full => full}
      followed={followed}
      onFollow={toggleFollowed}
    />
  );
}

const renderWorking = (name: string) =>
  render(
    <RestingTooltipProvider>
      <Working name={name} />
    </RestingTooltipProvider>
  );

const savedValue = () => {
  const [item] = useWorkbenchStore.getState().protocol.values.items;
  return 'name' in item ? item.value : undefined;
};

beforeEach(() => {
  useWorkbenchStore.getState().openProtocol(
    produce(blankProtocol(), draft => {
      draft.values.items.push({ id: 'total', name: 'Total well vol.', value: '80', unit: 'µL' });
      draft.calculations.items.push(
        { id: 'half', name: 'Half well', formula: 'Total well vol. / 2', unit: 'µL' },
        { id: 'quarter', name: 'Quarter well', formula: 'Half well / 2', unit: 'µL' },
        {
          id: 'third',
          name: 'Third well',
          formula: 'round up(Total well vol. / 3, 5 µL)',
          unit: 'µL',
        },
        {
          id: 'batch',
          name: 'Batch volume',
          formula: 'round up(Total well vol. × 5, 0.1 mL)',
          unit: 'mL',
        },
        {
          id: 'dose',
          name: 'Dose per well',
          formula: 'round(Total well vol. / 2, 5 µL)',
          unit: 'µL',
        },
        { id: 'misfit', name: 'Misfit', formula: 'Total well vol. / 4', unit: 'cells' },
        { id: 'quoting', name: 'Quoting', formula: 'Misfit × 3', unit: 'µL' }
      );
    }),
    'test.json'
  );
});

describe('a working', () => {
  it('reads name = formula in words = numbers = answer', () => {
    renderWorking('Half well');
    expect(screen.getByText('Total well vol.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '80 µL' })).toBeInTheDocument();
    expect(screen.getByText('40 µL')).toBeInTheDocument();
  });

  it('opens a typed number for editing in place and saves it to its one home', () => {
    renderWorking('Half well');
    fireEvent.click(screen.getByRole('button', { name: '80 µL' }));
    const field = screen.getByDisplayValue('80');
    fireEvent.change(field, { target: { value: '90' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(savedValue()).toBe('90');
  });

  it('keeps the box open while it is cleared to retype, and works it out once it is left', async () => {
    renderWorking('Quarter well');
    fireEvent.click(screen.getByRole('button', { name: '40 µL' }));
    fireEvent.click(screen.getByRole('button', { name: '80 µL' }));
    const field = screen.getByRole('textbox', { name: 'Amount' });
    for (const typed of ['', '1', '160']) {
      fireEvent.change(field, { target: { value: typed } });
      expect(screen.getByRole('textbox', { name: 'Amount' })).toBe(field);
      expect(field).toHaveValue(typed);
    }
    fireEvent.blur(field);
    expect(await screen.findByRole('button', { name: '160 µL' })).toBeInTheDocument();
    expect(savedValue()).toBe('160');
  });

  it('keeps the box open while its unit is changed to one the formula cannot use', () => {
    renderWorking('Third well');
    fireEvent.click(screen.getByRole('button', { name: '80 µL' }));
    const unitBox = () => screen.getByRole('combobox', { name: 'Amount, unit' });
    fireEvent.keyDown(unitBox(), { key: 'Enter' });
    expect(unitBox()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('option', { name: 'mM' }));
    expect(unitBox()).toHaveTextContent('mM');
    fireEvent.click(unitBox());
    fireEvent.click(screen.getByRole('option', { name: 'mL' }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Amount' }), { key: 'Enter' });
    expect(screen.getByRole('button', { name: '80 mL' })).toBeInTheDocument();
  });

  it('saves what was typed when the working goes away mid-edit', () => {
    const { unmount } = renderWorking('Half well');
    fireEvent.click(screen.getByRole('button', { name: '80 µL' }));
    fireEvent.change(screen.getByDisplayValue('80'), { target: { value: '70' } });
    unmount();
    expect(savedValue()).toBe('70');
  });

  it('follows a worked-out number to its own working underneath, and closes it again', () => {
    renderWorking('Quarter well');
    const halfWell = screen.getByRole('button', { name: '40 µL' });
    expect(screen.queryByRole('button', { name: '80 µL' })).toBeNull();
    fireEvent.click(halfWell);
    expect(halfWell).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: '80 µL' })).toBeInTheDocument();
    fireEvent.click(halfWell);
    expect(screen.queryByRole('button', { name: '80 µL' })).toBeNull();
    expect(savedValue()).toBe('80');
  });

  it("quotes ? for a number its unit can't show, and gives the reason in that number's own working", () => {
    renderWorking('Quoting');
    expect(screen.getByText('60 µL')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '?' }));
    expect(screen.getByText('Works out to a volume (20 µL), not cells')).toBeInTheDocument();
  });

  it('reads a rounding as the number before it, then what it rounds to', () => {
    renderWorking('Third well');
    expect(screen.getByText('26.7 µL')).toBeInTheDocument();
    expect(screen.getByText('30 µL')).toBeInTheDocument();
    expect(screen.getByText(/rounded up to the nearest/)).toBeInTheDocument();
  });

  it('shows no number before a rounding that changed nothing, in another unit', () => {
    renderWorking('Batch volume');
    expect(screen.getByText('0.4 mL')).toBeInTheDocument();
    expect(screen.queryByText('→')).toBeNull();
  });

  it('shows no number before a rounding that changed nothing, per well', () => {
    renderWorking('Dose per well');
    expect(screen.getByText('40 µL/well')).toBeInTheDocument();
    expect(screen.queryByText('→')).toBeNull();
  });
});

describe('a working whose number shares its name with another', () => {
  beforeEach(() => {
    useWorkbenchStore.getState().openProtocol(
      produce(blankProtocol(), draft => {
        draft.materials.items.push({
          id: 'm1',
          group: 'chem',
          type: 'Drug or inhibitor',
          name: 'Drug',
          shownFields: ['stock-concentration'],
          values: { 'stock-concentration': '10' },
          units: { 'stock-concentration': 'mM' },
          customFields: [],
          fieldLabels: {},
          isSetAside: false,
          recipe: [],
        });
        draft.values.items.push({ id: 'v1', name: 'Drug stock conc.', value: '5', unit: 'mM' });
        draft.calculations.items.push({
          id: 'double',
          name: 'Double dose',
          formula: '{Drug stock conc.|v1} × 2',
          unit: 'auto',
        });
      }),
      'test.json'
    );
  });

  it('edits the number it shows, not the one that holds the name', () => {
    renderWorking('Double dose');
    fireEvent.click(screen.getByRole('button', { name: '5 mM' }));
    fireEvent.change(screen.getByDisplayValue('5'), { target: { value: '6' } });
    fireEvent.keyDown(screen.getByDisplayValue('6'), { key: 'Enter' });
    expect(savedValue()).toBe('6');
  });
});

describe('a working that uses a calculation with no name yet', () => {
  beforeEach(() => {
    useWorkbenchStore.getState().openProtocol(
      produce(blankProtocol(), draft => {
        draft.values.items.push({ id: 'total', name: 'Total well vol.', value: '80', unit: 'µL' });
        draft.calculations.items.push(
          { id: 'fourth', name: '', formula: 'Total well vol. / 4', unit: 'µL' },
          { id: 'eighth', name: 'Eighth well', formula: '{Fourth|fourth} / 2', unit: 'µL' }
        );
      }),
      'test.json'
    );
  });

  it('follows it to its own working', () => {
    renderWorking('Eighth well');
    fireEvent.click(screen.getByRole('button', { name: '20 µL' }));
    expect(screen.getByRole('button', { name: '80 µL' })).toBeInTheDocument();
  });
});

describe('a Materials number changed in a working', () => {
  const ofMaterial = (id: string) => ({
    id,
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  });

  beforeEach(() => {
    useWorkbenchStore.getState().openProtocol(
      produce(blankProtocol(), draft => {
        draft.materials.items.push(
          {
            ...ofMaterial('drug'),
            group: 'chem',
            type: 'Drug or inhibitor',
            name: 'Drug',
            shownFields: ['stock-concentration'],
            values: { 'stock-concentration': '10' },
            units: { 'stock-concentration': 'mM' },
          },
          {
            ...ofMaterial('raji'),
            group: 'bio',
            type: 'Cell line',
            name: 'Raji',
            shownFields: ['total-cell-conc'],
            values: { 'total-cell-conc': '2' },
          }
        );
        draft.calculations.items.push(
          { id: 'double', name: 'Double dose', formula: 'Drug stock conc. × 2', unit: 'auto' },
          { id: 'cells', name: 'Cells in a mL', formula: 'Raji total cell conc. × 1 mL', unit: '' }
        );
      }),
      'test.json'
    );
  });

  const unitBox = () => screen.queryByRole('combobox', { name: 'Amount, unit' });

  it('writes a picked unit back to Materials', () => {
    renderWorking('Double dose');
    fireEvent.click(screen.getByRole('button', { name: '10 mM' }));
    fireEvent.click(unitBox() as HTMLElement);
    fireEvent.click(screen.getByRole('option', { name: 'µM' }));
    fireEvent.keyDown(unitBox() as HTMLElement, { key: 'Escape' });
    const [drug] = useWorkbenchStore.getState().protocol.materials.items;
    expect(drug.units['stock-concentration']).toBe('µM');
  });

  it('offers no other unit for a number Materials keeps in one unit', () => {
    renderWorking('Cells in a mL');
    fireEvent.click(screen.getByRole('button', { name: /^2 cells/ }));
    expect(unitBox()).toBeNull();
  });
});

describe("a lot's or vial's number changed in a working", () => {
  const listed = (
    id: string,
    type: string,
    name: string,
    row: { id: string; name: string; values: Record<string, string> }
  ) => ({
    id,
    group: 'bio',
    type,
    name,
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
    instances: {
      label: 'List',
      shownFields: Object.keys(row.values),
      customFields: [],
      rows: [{ ...row, units: {} }],
    },
  });

  beforeEach(() => {
    useWorkbenchStore.getState().openProtocol(
      produce(blankProtocol(), draft => {
        draft.materials.items.push(
          listed('lenti', 'Virus or vector', 'Lenti-GFP', {
            id: 'prep',
            name: 'Prep 2',
            values: { 'titer-per-ml': '1e8' },
          }),
          listed('pbmc', 'Primary cells', 'PBMC', {
            id: 'donor',
            name: 'Donor 1',
            values: { 'cells-per-vial': '5e6' },
          })
        );
        draft.plateMaps.push({
          ...newPlateMap(),
          plates: [{ id: 'p', labware: '96', name: '' }],
          lines: [
            { id: 'v', name: '', role: 'auto', values: [{ id: 'vv', text: 'Prep 2' }] },
            { id: 'c', name: '', role: 'auto', values: [{ id: 'cv', text: 'Donor 1' }] },
          ],
          samples: {
            'p:A1': {
              v: { valueId: 'vv', amount: '5', unit: 'MOI' },
              c: { valueId: 'cv', amount: '4e4', unit: 'cells' },
            },
          },
        });
      }),
      'test.json'
    );
  });

  const savedOnRow = (materialAt: number) =>
    useWorkbenchStore.getState().protocol.materials.items[materialAt].instances?.rows[0];

  const changeIn = (name: string, shown: string, was: string, value: string) => {
    renderWorking(name);
    fireEvent.click(screen.getByRole('button', { name: shown }));
    fireEvent.change(screen.getByDisplayValue(was), { target: { value } });
  };
  const finish = () =>
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Amount' }), { key: 'Enter' });

  it("saves a lot's titer on the lot, in a unit a titer can have", () => {
    changeIn('Prep 2 vol./well', '1.00E+8 TU/mL', '1e8', '2e8');
    fireEvent.click(screen.getByRole('combobox', { name: 'Amount, unit' }));
    fireEvent.click(screen.getByRole('option', { name: 'PFU/mL' }));
    finish();
    expect(savedOnRow(0)?.values).toEqual({ 'titer-per-ml': '2e8' });
    expect(savedOnRow(0)?.units).toEqual({ 'titer-per-ml': 'PFU/mL' });
  });

  it("saves a donor's cells per vial on the donor", () => {
    changeIn('Donor 1 vials to thaw', '5.00E+6 cells', '5e6', '1e7');
    finish();
    expect(savedOnRow(1)?.values).toEqual({ 'cells-per-vial': '1e7' });
  });
});

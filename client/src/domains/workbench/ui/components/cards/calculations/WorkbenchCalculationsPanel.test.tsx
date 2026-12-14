import { fireEvent, render, screen, within } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { plateMapWith } from '../../../../utils/plateMap/fixtures/plateMaps';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchCalculationsPanel } from './WorkbenchCalculationsPanel';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const { getState } = useWorkbenchStore;

const material = (id: string, name: string): MaterialItem => ({
  id,
  group: 'bio',
  type: 'Primary cells',
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

function openWith(calculations: Protocol['calculations']['items']) {
  const protocol = blankProtocol();
  protocol.materials.items = [
    material('pbmc', 'PBMC'),
    material('cd3', 'CD3'),
    material('cd3-beads', 'CD3 beads'),
  ];
  protocol.calculations = { items: calculations };
  getState().openProtocol(protocol, 'calculations.json');
}

const showPanel = () =>
  render(
    <RestingTooltipProvider>
      <WorkbenchCalculationsPanel />
    </RestingTooltipProvider>
  );

const nameBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Calculation name' });
const savedCalculation = (id: string) =>
  getState().protocol.calculations.items.find(item => item.id === id);
const boardName = (id: string) => getState().board.ids.get(id)?.name;
const boardNames = () =>
  getState().protocol.calculations.items.map(item => getState().board.ids.get(item.id)?.name);

describe("a calculation's row", () => {
  it('shows a per-well answer per well, and ? when its unit does not fit', () => {
    openWith([
      { id: 'c1', name: 'Spike vol./well', formula: '25 µL × 2', unit: 'µL' },
      { id: 'c2', name: 'Spike count', formula: '25 µL × 2', unit: 'cells' },
    ]);
    showPanel();
    expect(screen.getByRole('button', { name: 'Spike vol./well 50 µL/well' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spike count ?' })).toBeInTheDocument();
  });
});

describe('cells at several cells/well', () => {
  const cardWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get');
  afterAll(() => cardWidth.mockRestore());

  const openTwoDensities = () => {
    const protocol = blankProtocol();
    protocol.materials.items = [
      { ...material('raji', 'Raji'), type: 'Cell line', values: { 'live-cell-conc': '1e6' } },
    ];
    protocol.values.items = [{ id: 'v', name: 'Raji Vol./well', value: '100', unit: 'µL' }];
    protocol.plateMaps = [
      plateMapWith({
        plates: [{ id: 'p', labware: '96', name: '' }],
        lines: [{ id: 'l', name: '', role: 'auto', values: [{ id: 'r', text: 'Raji' }] }],
        samples: {
          'p:A1': { l: { valueId: 'r', amount: '2e4', unit: 'cells' } },
          'p:A2': { l: { valueId: 'r', amount: '2e4', unit: 'cells' } },
          'p:A3': { l: { valueId: 'r', amount: '8e4', unit: 'cells' } },
        },
      }),
    ];
    getState().openProtocol(protocol, 'cells.json');
    showPanel();
  };
  const openNeeded = () =>
    fireEvent.click(screen.getAllByRole('button', { name: /^Total needed.*4\.00E\+4 cells$/ })[0]);

  it('are a row per tube with its own math, and a total, in a wide card', () => {
    cardWidth.mockReturnValue(900);
    openTwoDensities();
    const table = screen.getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map(header => header.textContent?.toLowerCase())
    ).toEqual([
      'total needed',
      'plating conc.',
      'suspension to make',
      'stock to take',
      'diluent to add',
    ]);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map(row => [...row.children].map(cell => cell.textContent))).toEqual([
      [
        '2.00E+4 cells/well · 2 wells',
        '4.00E+4 cells',
        '2.00E+5 cells/mL',
        '200 µL',
        '40 µL',
        '160 µL',
      ],
      [
        '8.00E+4 cells/well · 1 well',
        '8.00E+4 cells',
        '8.00E+5 cells/mL',
        '100 µL',
        '80 µL',
        '20 µL',
      ],
      ['All Raji', '1.20E+5 cells', '', '', '120 µL', ''],
    ]);
    openNeeded();
    expect(table).toHaveTextContent('Wells at 2.00E+4');
    expect(table).toHaveTextContent('Cells/well at 2.00E+4');
  });

  it('are a short list per tube in a card too narrow for the table', () => {
    cardWidth.mockReturnValue(400);
    openTwoDensities();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const tube = (name: string) => screen.getByRole('region', { name });
    expect(tube('2.00E+4 cells/well')).toHaveTextContent('2 wells');
    expect(
      within(tube('8.00E+4 cells/well'))
        .getAllByRole('button')
        .map(line => line.textContent)
    ).toEqual([
      'Total needed8.00E+4 cells',
      'Plating conc.8.00E+5 cells/mL',
      'Suspension to make100 µL',
      'Stock to take80 µL',
      'Diluent to add20 µL',
    ]);
    expect(
      within(tube('All Raji'))
        .getAllByRole('button')
        .map(line => line.textContent)
    ).toEqual(['Total needed1.20E+5 cells', 'Stock to take120 µL']);
    openNeeded();
    expect(tube('2.00E+4 cells/well')).toHaveTextContent('Wells at 2.00E+4');
  });
});

describe('renaming in the calculation editor', () => {
  it('keeps a calculation in its own section while a typed name starts with a material', () => {
    openWith([{ id: 'c1', name: 'Total', formula: '2', unit: 'auto' }]);
    showPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Total' }));
    fireEvent.change(nameBox(), { target: { value: 'PBMC t' } });
    fireEvent.change(nameBox(), { target: { value: 'PBMC to' } });
    expect(boardName('c1')).toBe('PBMC to');
    expect(savedCalculation('c1')?.materialId).toBeUndefined();
  });

  it('keeps a calculation with its material while a typed name starts like a longer one', () => {
    openWith([
      {
        id: 'c1',
        name: 'Count',
        materialId: 'cd3',
        materialName: 'CD3',
        formula: '2',
        unit: 'auto',
      },
    ]);
    showPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Count' }));
    fireEvent.change(nameBox(), { target: { value: 'beads count' } });
    fireEvent.change(nameBox(), { target: { value: 'beads counts' } });
    expect(boardName('c1')).toBe('CD3 beads counts');
    expect(savedCalculation('c1')?.materialId).toBe('cd3');
  });
});

describe("a material section's add box", () => {
  const pbmcCalculation = {
    id: 'c1',
    name: 'Count',
    materialId: 'pbmc',
    materialName: 'PBMC',
    formula: '2',
    unit: 'auto',
  };
  const addToPbmc = (text: string) => {
    const box = screen.getByRole('textbox', { name: 'Add to PBMC' });
    fireEvent.change(box, { target: { value: text } });
    fireEvent.keyDown(box, { key: 'Enter' });
  };

  it('does not name the material twice when the typed name already starts with it', () => {
    openWith([pbmcCalculation]);
    showPanel();
    addToPbmc('PBMC  total = 2');
    expect(boardNames()).toEqual(['PBMC count', 'PBMC total']);
    expect(getState().protocol.calculations.items[1].materialId).toBe('pbmc');
  });

  it('adds nothing for a formula without a name', () => {
    openWith([pbmcCalculation]);
    showPanel();
    addToPbmc('= 2');
    expect(boardNames()).toEqual(['PBMC count']);
  });
});

describe('adding a missing name from a material calculation', () => {
  it("links the material's new value into the formula, so the problem is gone", () => {
    openWith([
      {
        id: 'c1',
        name: 'Extra',
        materialId: 'pbmc',
        materialName: 'PBMC',
        formula: 'Spare amount × 2',
        unit: 'auto',
      },
    ]);
    showPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Extra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add "Spare amount" as a value' }));
    const [added] = getState().protocol.values.items;
    expect(boardName(added.id)).toBe('PBMC spare amount');
    expect(savedCalculation('c1')?.formula).toBe(`{PBMC spare amount|${added.id}} × 2`);
    expect(screen.queryByRole('button', { name: /as a value/ })).toBeNull();
  });

  it('keeps a quote of a removed name as it is, even where a short name matches it', () => {
    const protocol = blankProtocol();
    protocol.materials.items = [material('pbmc', 'PBMC')];
    protocol.values.items = [{ id: 'v1', name: 'PBMC per well', value: '5', unit: 'µL' }];
    protocol.calculations.items = [
      {
        id: 'c1',
        name: 'Extra',
        materialId: 'pbmc',
        materialName: 'PBMC',
        formula: '{Per well|gone} × 2',
        unit: 'auto',
      },
    ];
    getState().openProtocol(protocol, 'calculations.json');
    expect(savedCalculation('c1')?.formula).toBe('{Per well|gone} × 2');
  });
});

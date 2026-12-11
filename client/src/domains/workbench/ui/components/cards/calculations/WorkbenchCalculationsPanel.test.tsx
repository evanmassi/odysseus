import { fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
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

function openWith(
  calculations: Protocol['calculations']['items'],
  materialSections: string[] = []
) {
  const protocol = blankProtocol();
  protocol.materials.items = [
    material('pbmc', 'PBMC'),
    material('cd3', 'CD3'),
    material('cd3-beads', 'CD3 beads'),
  ];
  protocol.calculations = { items: calculations, materialSections };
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
  const addToPbmc = (text: string) => {
    const box = screen.getByRole('textbox', { name: 'Add to PBMC' });
    fireEvent.change(box, { target: { value: text } });
    fireEvent.keyDown(box, { key: 'Enter' });
  };

  it('does not name the material twice when the typed name already starts with it', () => {
    openWith([], ['pbmc']);
    showPanel();
    addToPbmc('PBMC  total = 2');
    expect(boardNames()).toEqual(['PBMC total']);
    expect(getState().protocol.calculations.items[0].materialId).toBe('pbmc');
  });

  it('adds nothing for a formula without a name', () => {
    openWith([], ['pbmc']);
    showPanel();
    addToPbmc('= 2');
    expect(getState().protocol.calculations.items).toEqual([]);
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

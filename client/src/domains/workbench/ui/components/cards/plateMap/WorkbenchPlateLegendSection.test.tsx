import { colorLinesOf } from '@odysseus/shared-schemas';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { APP_ROOT_ID } from '../../../../utils/dom/appRoot';
import { lineLayers } from '../../../../utils/plateMap/plateLayers';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { plateMapCounts } from '../../../../utils/plateMap/plateMapNames';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';
import { WorkbenchNameTray } from '../../tray/WorkbenchNameTray';
import { WorkbenchCalculationEditor } from '../calculations/WorkbenchCalculationEditor';

import { WorkbenchPlateLegendSection } from './WorkbenchPlateLegendSection';

import type { PlateMap, CalculationItem, ProtocolControl } from '@odysseus/shared-schemas';

const DRUG_PLATE: PlateMap = {
  ...newPlateMap(),
  id: 'map',
  plates: [{ id: 'p', labware: '96', name: '' }],
  lines: [{ id: 'line', name: '', role: 'fill', values: [{ id: 'aspirin', text: 'Aspirin' }] }],
  samples: { 'p:A1': { line: { valueId: 'aspirin' } } },
};
const DOSE: CalculationItem = {
  id: 'c1',
  name: 'Dose',
  formula: '2 *',
  unit: 'auto',
};

const onClose = vi.fn();
const onSelectWells = vi.fn();

function openLegendBesideFormula(plate = DRUG_PLATE, controls: ProtocolControl[] = []) {
  useWorkbenchStore
    .getState()
    .openProtocol(
      { ...blankProtocol(), plateMaps: [plate], calculations: { items: [DOSE] }, controls },
      'legend.json'
    );
  const appRoot = document.createElement('div');
  appRoot.id = APP_ROOT_ID;
  render(
    <RestingTooltipProvider>
      <WorkbenchPlateLegendSection
        card={{ ...plate, side: 'assay', activeTabId: '', showsReplicatesAsOne: false }}
        layers={lineLayers(plate, {}, colorLinesOf(plate), useWorkbenchStore.getState().board)}
        counts={plateMapCounts(plate)}
        onSelectWells={onSelectWells}
      />
      <WorkbenchCalculationEditor
        calculation={DOSE}
        material={undefined}
        board={useWorkbenchStore.getState().board}
        anchorOf={() => undefined}
        onChange={() => undefined}
        onAddMissing={() => undefined}
        onRemove={() => undefined}
        onClose={onClose}
      />
      <WorkbenchNameTray />
    </RestingTooltipProvider>,
    { container: document.body.appendChild(appRoot) }
  );
}

function pressAndRelease(element: HTMLElement) {
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  fireEvent.mouseUp(element);
  fireEvent.click(element);
}

const swatch = () => screen.getByRole('button', { name: 'Change the color of Aspirin' });
const legendName = () => screen.getByRole('button', { name: 'Aspirin' });
const colorChoices = () => screen.queryByRole('group', { name: 'Pick a color' });
const formula = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Formula' });

describe('clicking a name on the legend', () => {
  beforeEach(() => onClose.mockClear());

  it('only inserts while a formula is being typed, and keeps the formula open', () => {
    openLegendBesideFormula();
    formula().focus();
    formula().setSelectionRange(DOSE.formula.length, DOSE.formula.length);
    pressAndRelease(swatch());
    expect(colorChoices()).toBeNull();
    expect(formula()).toHaveValue('2 * Aspirin wells ');
    pressAndRelease(legendName());
    expect(screen.queryByRole('textbox', { name: 'Rename Aspirin' })).toBeNull();
    expect(formula()).toHaveValue('2 * Aspirin wells Aspirin wells ');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('recolors from the swatch and renames from the name otherwise, leaving the formula', () => {
    openLegendBesideFormula();
    formula().blur();
    pressAndRelease(swatch());
    expect(colorChoices()).toBeInTheDocument();
    pressAndRelease(legendName());
    expect(screen.getByRole('textbox', { name: 'Rename Aspirin' })).toBeInTheDocument();
    expect(formula()).toHaveValue('2 *');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the colors opened from a legend swatch', () => {
  const openColors = () => {
    openLegendBesideFormula();
    fireEvent.click(swatch());
    const color = within(colorChoices()!).getAllByRole('button')[0];
    act(() => color.focus());
    return color;
  };

  it('close on Escape and go back to the swatch', () => {
    fireEvent.keyDown(openColors(), { key: 'Escape' });
    expect(colorChoices()).toBeNull();
    expect(swatch()).toHaveFocus();
  });

  it('close on Escape from the swatch itself', () => {
    openColors();
    act(() => swatch().focus());
    fireEvent.keyDown(swatch(), { key: 'Escape' });
    expect(colorChoices()).toBeNull();
  });

  it('go back to the swatch once one is chosen', () => {
    fireEvent.click(openColors());
    expect(colorChoices()).toBeNull();
    expect(swatch()).toHaveFocus();
  });
});

describe('a well that holds what a control holds', () => {
  const UNTREATED: ProtocolControl = { id: 'untreated', name: 'Untreated', color: '#62b8b0' };
  const raji = { valueId: 'raji' };
  const CONTROL_PLATE: PlateMap = {
    ...DRUG_PLATE,
    lines: [
      ...DRUG_PLATE.lines,
      { id: 'cells', name: '', role: 'band', values: [{ id: 'raji', text: 'Raji' }] },
    ],
    samples: {
      'p:A1': { line: { valueId: 'aspirin' }, cells: raji },
      'p:A2': { cells: raji },
      'p:A3': { cells: raji },
    },
    control: { 'p:A2': UNTREATED.id },
  };

  it('is pointed out under Controls, and Select it picks it on the plate', () => {
    onSelectWells.mockClear();
    openLegendBesideFormula(CONTROL_PLATE, [UNTREATED]);
    expect(
      screen.getByText(/1 well holds what Untreated wells hold but isn.t marked Untreated\./)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Select it' }));
    expect(onSelectWells).toHaveBeenCalledWith(['p:A3']);
  });
});

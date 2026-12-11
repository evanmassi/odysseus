import { act, fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { updateCalculation } from '../../../../utils/formulas/calculationEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchCalculationEditor } from './WorkbenchCalculationEditor';

const { getState } = useWorkbenchStore;

function OpenEditor() {
  const calculation = useWorkbenchStore(state => state.protocol.calculations.items[0]);
  const board = useWorkbenchStore(state => state.board);
  return (
    <WorkbenchCalculationEditor
      calculation={calculation}
      material={undefined}
      board={board}
      anchorOf={() => undefined}
      onChange={change =>
        getState().updateProtocol(draft =>
          updateCalculation(draft, calculation.id, change, undefined)
        )
      }
      onAddMissing={() => undefined}
      onRemove={() => undefined}
      onClose={() => undefined}
    />
  );
}

const showEditor = () =>
  render(
    <RestingTooltipProvider>
      <OpenEditor />
    </RestingTooltipProvider>
  );

const formulaBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Formula' });
const nameBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Calculation name' });
const saved = () => getState().protocol.calculations.items[0];

beforeEach(() => {
  const protocol = blankProtocol();
  protocol.values.items = [{ id: 'v1', name: 'Per well', value: '100', unit: 'µL' }];
  protocol.calculations.items = [
    { id: 'f1', name: 'Total', formula: 'Per well * 96', unit: 'auto' },
  ];
  getState().openProtocol(protocol, 'plate.json');
});

describe('the calculation editor', () => {
  it('shows what an undo from outside brings back, and builds on it', () => {
    showEditor();
    fireEvent.change(nameBox(), { target: { value: 'Total volume' } });
    fireEvent.change(formulaBox(), { target: { value: 'Per well * 48' } });
    act(() => getState().undo());
    expect([nameBox().value, formulaBox().value]).toEqual(['Total', 'Per well * 96']);
    fireEvent.change(formulaBox(), { target: { value: 'Per well * 960' } });
    expect(saved()).toMatchObject({ name: 'Total', formula: '{Per well|v1} * 960' });
  });

  it('keeps the text as typed while the saved formula links its names', () => {
    showEditor();
    fireEvent.change(formulaBox(), { target: { value: 'per well * 2' } });
    expect(saved().formula).toBe('{Per well|v1} * 2');
    expect(formulaBox()).toHaveValue('per well * 2');
  });
});

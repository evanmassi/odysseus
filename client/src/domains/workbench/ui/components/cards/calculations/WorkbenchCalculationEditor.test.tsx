import { act, fireEvent, render, screen, within } from '@testing-library/react';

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

  it('takes a suggestion in place of everything typed of its name, hyphen and all', () => {
    act(() =>
      getState().updateProtocol(draft => {
        draft.values.items.push(
          { id: 'v2', name: 'anti-CD3', value: '2', unit: 'µL' },
          { id: 'v3', name: 'CD4 count', value: '3', unit: '' },
          { id: 'v4', name: 'Total used', value: '4', unit: 'µL' }
        );
      })
    );
    showEditor();
    const firstSuggestion = () => {
      const list = screen.getByRole('listbox', { name: 'Names and functions' });
      return within(list).getAllByRole('option')[0];
    };
    const typeFormula = (text: string) =>
      fireEvent.change(formulaBox(), { target: { value: text } });
    typeFormula('2 * anti-CD');
    expect(firstSuggestion()).toHaveTextContent('anti-CD3');
    fireEvent.keyDown(formulaBox(), { key: 'Enter' });
    expect(formulaBox()).toHaveValue('2 * anti-CD3 ');
    typeFormula('Per well-Tot');
    fireEvent.keyDown(formulaBox(), { key: 'Enter' });
    expect(formulaBox()).toHaveValue('Per well-Total used ');
  });

  it('keeps saying a number was removed after the box is left', () => {
    act(() =>
      getState().updateProtocol(draft => {
        draft.values.items = [{ id: 'v2', name: 'TGF-β dose', value: '5', unit: '' }];
      })
    );
    showEditor();
    expect(screen.getByText('Per well was removed')).toBeInTheDocument();
    fireEvent.change(formulaBox(), { target: { value: 'Per well * TGF-beta dose' } });
    fireEvent.blur(formulaBox());
    expect(formulaBox()).toHaveValue('Per well * TGF-β dose');
    expect(saved().formula).toBe('{Per well|v1} * {TGF-β dose|v2}');
    expect(screen.getByText('Per well was removed')).toBeInTheDocument();
  });

  it('turns a lone x into × when the box is left', () => {
    showEditor();
    fireEvent.change(formulaBox(), { target: { value: '2 x Per well' } });
    expect(formulaBox()).toHaveValue('2 x Per well');
    fireEvent.blur(formulaBox());
    expect(formulaBox()).toHaveValue('2 × Per well');
    expect(saved().formula).toBe('2 × {Per well|v1}');
  });

  it('keeps the text as typed while the saved formula links its names', () => {
    showEditor();
    fireEvent.change(formulaBox(), { target: { value: 'per well * 2' } });
    expect(saved().formula).toBe('{Per well|v1} * 2');
    expect(formulaBox()).toHaveValue('per well * 2');
  });
});

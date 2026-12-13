import { act, fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchProcedurePanel } from './WorkbenchProcedurePanel';

function openSteps(...texts: string[]) {
  const protocol = produce(blankProtocol(), draft => {
    for (const text of texts) {
      draft.pages[0].steps.push({ id: text, kind: 'step', level: 1, text, isMeanwhile: false });
    }
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'steps.json');
  const card = protocol.cards.find(candidate => candidate.type === 'procedure');
  if (card?.type !== 'procedure') throw new Error('no Procedure card');
  render(
    <RestingTooltipProvider>
      <WorkbenchProcedurePanel card={card} />
    </RestingTooltipProvider>
  );
}

const step = (text: string) => screen.getByRole('button', { name: text });
const stepText = () => screen.queryByRole('textbox', { name: 'Step text' });
const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });

describe('finishing a step from the keyboard', () => {
  beforeEach(() => {
    openSteps('Wash', 'Spin');
    act(() => step('Spin').focus());
    press('Enter');
    act(() => stepText()?.focus());
  });

  it('stays on the step after Enter', () => {
    expect(press('Enter')).toBe(false);
    expect(stepText()).not.toBeInTheDocument();
    expect(step('Spin')).toHaveFocus();
  });

  it('leaves the step open on Escape', () => {
    press('Escape');
    expect(stepText()).toHaveFocus();
  });
});

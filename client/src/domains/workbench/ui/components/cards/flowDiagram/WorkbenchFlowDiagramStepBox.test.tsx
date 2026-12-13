import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { flowDiagramModel } from '../../../../utils/flowDiagram/flowDiagramModel';
import { calculateBoard } from '../../../../utils/formulas/boardCalculation';
import { WorkbenchStepPreview } from '../procedure/WorkbenchStepPreview';

import { WorkbenchFlowDiagramStepBox } from './WorkbenchFlowDiagramStepBox';

import type { ProtocolStep } from '@odysseus/shared-schemas';

const material = (id: string, name: string, isSetAside: boolean) =>
  ({ kind: 'item', id, name, groupTitle: '', hint: '', label: '', isSetAside }) as const;

const board = calculateBoard([
  material('buffer', 'Wash buffer', true),
  material('pbs', 'PBS', false),
]);

const step = (id: string, text: string, level: 1 | 2 = 1): ProtocolStep => ({
  id,
  kind: 'step',
  level,
  text,
  isMeanwhile: false,
});

function showBox(...steps: ProtocolStep[]) {
  const [box] = flowDiagramModel(steps, board).boxes;
  render(
    <RestingTooltipProvider>
      <WorkbenchFlowDiagramStepBox
        placed={{ step: box.step, x: 0, y: 0, width: 300, height: 70, duringOf: undefined }}
        isPlace={false}
        isDone={false}
        onSelect={() => undefined}
        onOpen={() => undefined}
      />
    </RestingTooltipProvider>
  );
}

const PROCEDURE_TEXT = 'Add {Wash buffer|buffer} and {EDTA|gone} to {PBS|pbs}.';

describe('a quote of a material that is gone, in the flow diagram', () => {
  it('is struck through in amber when set aside and red when removed', () => {
    showBox(step('add', PROCEDURE_TEXT));
    expect(screen.getByText('Wash buffer')).toHaveClass('text-warning-text', 'line-through');
    expect(screen.getByText('EDTA')).toHaveClass('text-danger-text');
    expect(screen.getByRole('button')).toHaveTextContent('1AddWash buffer and EDTA to PBS.');
  });

  it('is marked in a sub-step too', () => {
    showBox(step('add', 'Add cells.'), step('wash', 'Rinse with {Wash buffer|buffer}.', 2));
    expect(screen.getByText('Wash buffer')).toHaveClass('text-warning-text', 'line-through');
  });

  it('looks the way Procedure shows it', () => {
    showBox(step('add', PROCEDURE_TEXT));
    const inDiagram = ['Wash buffer', 'EDTA'].map(name => screen.getByText(name).className);
    cleanup();
    render(
      <RestingTooltipProvider>
        <WorkbenchStepPreview text="{EDTA|gone}" />
      </RestingTooltipProvider>
    );
    expect(inDiagram[1]).toBe(screen.getByText('EDTA').className);
  });

  it.each([
    ['Wash buffer', 'Set aside in Materials'],
    ['EDTA', 'was removed'],
  ])('says why on hover: %s', async (name, reason) => {
    showBox(step('add', PROCEDURE_TEXT));
    fireEvent.pointerMove(screen.getByText(name), { pointerType: 'mouse' });
    expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
  });
});

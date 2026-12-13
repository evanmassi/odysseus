import { act, fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useStepEditingStore } from '../../../../stores/stepEditingStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchFlowDiagramPanel } from './WorkbenchFlowDiagramPanel';

import type { ProtocolStep } from '@odysseus/shared-schemas';

const step = (id: string, text: string): ProtocolStep => ({
  id,
  kind: 'step',
  level: 1,
  text,
  isMeanwhile: false,
});

const editingStepId = () => useStepEditingStore.getState().editingStepId;

function showDiagram(...steps: ProtocolStep[]) {
  const protocol = blankProtocol();
  const [page] = protocol.pages;
  page.steps = steps;
  useWorkbenchStore.getState().openProtocol(protocol, 'test.json');
  render(
    <RestingTooltipProvider>
      <WorkbenchFlowDiagramPanel
        card={{
          id: 'flow',
          type: 'flowDiagram',
          title: '',
          page: page.id,
          x: 0,
          y: 0,
          w: 12,
          h: 8,
          isCollapsed: false,
        }}
      />
    </RestingTooltipProvider>
  );
}

const cardWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1100);

beforeEach(() => act(() => useStepEditingStore.getState().editStep(undefined)));

afterAll(() => cardWidth.mockRestore());

describe('a wait on an arrow of the flow diagram', () => {
  it('opens its step in Procedure with a double-click, as a box does', () => {
    showDiagram(
      step('stain', 'Add 50 µL stain.'),
      step('rest', 'Rest 1 h at 37 °C.'),
      step('wash', 'Wash the cells.')
    );
    fireEvent.doubleClick(screen.getByText('1 h'));
    expect(editingStepId()).toBe('rest');
  });

  it('opens the step it is the end of, when that step also acts', () => {
    showDiagram(
      step('stain', 'Add 50 µL stain and incubate 30 min at 4 °C.'),
      step('wash', 'Wash the cells.')
    );
    fireEvent.doubleClick(screen.getByText('30 min'));
    expect(editingStepId()).toBe('stain');
  });
});

describe('a step of the flow diagram from the keyboard', () => {
  const pressEnter = (element: HTMLElement) => fireEvent.keyDown(element, { key: 'Enter' });

  it('opens with Enter, from its box or from its wait', () => {
    showDiagram(
      step('stain', 'Add 50 µL stain.'),
      step('rest', 'Rest 1 h at 37 °C.'),
      step('wash', 'Wash the cells.')
    );
    expect(pressEnter(screen.getByText('1 h').closest('button')!)).toBe(false);
    expect(editingStepId()).toBe('rest');
    expect(pressEnter(screen.getByText(/the cells/).closest('button')!)).toBe(false);
    expect(editingStepId()).toBe('wash');
  });
});

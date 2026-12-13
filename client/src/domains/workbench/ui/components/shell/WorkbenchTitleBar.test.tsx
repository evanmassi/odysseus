import { Profiler } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { WorkbenchTitleBar } from './WorkbenchTitleBar';

const { openProtocol, updateProtocol } = useWorkbenchStore.getState();

const addStep = (id: string) =>
  act(() =>
    updateProtocol(draft => {
      draft.pages[0].steps.push({ id, kind: 'step', level: 1, text: id, isMeanwhile: false });
    })
  );

describe('the title bar', () => {
  it('redraws for its own fields and the saved state, not for edits elsewhere', () => {
    openProtocol(blankProtocol(), 'Untitled.json');
    const onDraw = vi.fn();
    render(
      <Profiler id="title bar" onRender={onDraw}>
        <WorkbenchTitleBar onSaveUnderId={vi.fn()} />
      </Profiler>
    );
    addStep('first');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    onDraw.mockClear();
    addStep('second');
    addStep('third');
    expect(onDraw).toHaveBeenCalledTimes(0);
    fireEvent.change(screen.getByRole('textbox', { name: 'Protocol title' }), {
      target: { value: 'Killing assay' },
    });
    expect(screen.getByText('KillingAssay')).toBeInTheDocument();
    expect(onDraw).toHaveBeenCalledTimes(1);
  });
});

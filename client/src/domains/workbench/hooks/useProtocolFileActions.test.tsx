import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

import { ProtocolFileService } from '../services/ProtocolFileService';
import { selectIsDirty, useWorkbenchStore } from '../stores/workbenchStore';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';
import { readProtocolFile, writeProtocolFile } from '../utils/protocolFile/protocolFile';

import { useFocusLeave } from './useFocusLeave';
import { useProtocolFileActions } from './useProtocolFileActions';

const { getState } = useWorkbenchStore;

const retitle = (title: string) =>
  getState().updateProtocol(draft => {
    draft.title = title;
  });

async function showWorkbench() {
  const shown = renderHook(() => useProtocolFileActions(() => Promise.resolve(true)));
  await act(async () => undefined);
  return shown;
}

beforeEach(() => {
  localStorage.clear();
  useWorkbenchStore.setState(useWorkbenchStore.getInitialState(), true);
});

describe('the Workbench page and the recovery copy', () => {
  it('restores the copy once per page load, so coming back keeps the protocol, its undo and its page', async () => {
    ProtocolFileService.saveRecoveryCopy({
      fileText: writeProtocolFile({ ...blankProtocol(), title: 'Recovered' }),
      fileName: 'plate.json',
      isDirty: true,
    });
    const firstVisit = await showWorkbench();
    expect(getState().protocol.title).toBe('Recovered');
    retitle('Edited');
    getState().updateProtocol(draft => {
      draft.pages.push({ id: 'second', name: 'Page 2', steps: [] });
    });
    getState().showPage('second');
    firstVisit.unmount();
    await showWorkbench();
    expect({
      title: getState().protocol.title,
      page: getState().activePageId,
      canUndo: getState().past.length > 0,
    }).toEqual({ title: 'Edited', page: 'second', canUndo: true });
  });

  it('writes an edit made just before leaving the page into the copy', async () => {
    const visit = await showWorkbench();
    retitle('Last edit');
    visit.unmount();
    const copy = ProtocolFileService.loadRecoveryCopy();
    expect(copy && readProtocolFile(copy.fileText).title).toBe('Last edit');
  });

  it('keeps the copy compact, without the saved file’s indentation', async () => {
    const visit = await showWorkbench();
    retitle('Compact');
    visit.unmount();
    expect(ProtocolFileService.loadRecoveryCopy()?.fileText).not.toContain('\n');
  });
});

function TitleFinishedOnLeave() {
  useProtocolFileActions(() => Promise.resolve(true));
  const leave = useFocusLeave(() => retitle('Finished on leave'));
  return (
    <span onBlur={leave.onBlur} onFocus={leave.onFocus}>
      <input aria-label="Title" />
    </span>
  );
}

describe('saving with Ctrl+S', () => {
  afterEach(() => vi.restoreAllMocks());

  it('saves what a field finishes when it is left, and is clean afterwards', async () => {
    const download = vi.spyOn(ProtocolFileService, 'download').mockImplementation(() => undefined);
    render(<TitleFinishedOnLeave />);
    screen.getByRole('textbox', { name: 'Title' }).focus();
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => expect(download).toHaveBeenCalled());
    const [, savedText] = download.mock.calls[0];
    expect(readProtocolFile(savedText).title).toBe('Finished on leave');
    await waitFor(() => expect(getState().protocol.title).toBe('Finished on leave'));
    expect(selectIsDirty(getState())).toBe(false);
  });
});

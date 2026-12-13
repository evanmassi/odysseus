import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

import { ProtocolFileService } from '../services/ProtocolFileService';
import { useMaterialMemoryStore } from '../stores/materialMemoryStore';
import { selectIsDirty, useWorkbenchStore } from '../stores/workbenchStore';
import { EMPTY_LAB_MEMORY } from '../utils/materials/materialMemory';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';
import { readProtocolFile, writeProtocolFile } from '../utils/protocolFile/protocolFile';

import { useFocusLeave } from './useFocusLeave';
import { useProtocolFileActions } from './useProtocolFileActions';

import type { MaterialItem } from '@odysseus/shared-schemas';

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

describe('lab memory and the file’s own fluors', () => {
  it('follows a fluor corrected in the file', async () => {
    await showWorkbench();
    getState().updateProtocol(draft => {
      draft.fluors.push({ name: 'Qx 700', lasers: [640], peak: 700 });
    });
    getState().updateProtocol(draft => {
      draft.fluors[0] = { name: 'Qx 700', lasers: [561], peak: 720 };
    });
    expect(Object.values(useMaterialMemoryStore.getState().memory.fluors)).toEqual([
      { name: 'Qx 700', lasers: [561], peak: 720 },
    ]);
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

const staurosporine: MaterialItem = {
  id: 'drug',
  group: 'chem',
  type: 'Drug or inhibitor',
  name: 'Staurosporine',
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
};

const addStaurosporine = () =>
  act(() =>
    getState().updateProtocol(draft => {
      draft.materials.items.push(staurosporine);
    })
  );

const learnedStaurosporine = () =>
  useMaterialMemoryStore.getState().memory.materials['staurosporine'];

function MaterialTyping() {
  useProtocolFileActions(() => Promise.resolve(true));
  return <input aria-label="Lot" />;
}

describe('lab memory learning the open protocol’s materials', () => {
  beforeEach(() => useMaterialMemoryStore.setState({ memory: EMPTY_LAB_MEMORY }));

  it('learns with no Materials card on screen', async () => {
    await showWorkbench();
    addStaurosporine();
    await waitFor(() =>
      expect(learnedStaurosporine()).toMatchObject({ type: 'Drug or inhibitor' })
    );
  });

  it('waits while a box is being typed in, and learns once it is left', async () => {
    render(<MaterialTyping />);
    const box = screen.getByRole('textbox', { name: 'Lot' });
    box.focus();
    addStaurosporine();
    await act(() => new Promise(resolve => setTimeout(resolve, 400)));
    expect(learnedStaurosporine()).toBeUndefined();
    act(() => box.blur());
    await waitFor(() => expect(learnedStaurosporine()).toBeDefined());
  });
});

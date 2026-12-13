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

describe('opening another file while a box is being typed in', () => {
  it('saves the box into the open protocol first, then asks before discarding it', async () => {
    const titleWhenAsked = vi.fn();
    function TitleTyping() {
      const { openUpload } = useProtocolFileActions(async () => {
        titleWhenAsked(getState().protocol.title);
        return false;
      });
      const leave = useFocusLeave(() => retitle('Finished on leave'));
      const other = writeProtocolFile({ ...blankProtocol(), title: 'Other file' });
      return (
        <span onBlur={leave.onBlur} onFocus={leave.onFocus}>
          <input aria-label="Title" />
          <button
            type="button"
            onClick={() =>
              void openUpload({
                name: 'other.json',
                text: () => Promise.resolve(other),
              } as File)
            }
          >
            Open
          </button>
        </span>
      );
    }
    render(<TitleTyping />);
    screen.getByRole('textbox', { name: 'Title' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(getState().protocol.title).not.toBe(''));
    expect(titleWhenAsked).toHaveBeenCalledWith('Finished on leave');
    expect(getState().protocol.title).toBe('Finished on leave');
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

  it('learns the protocol that was already open when the page is shown', async () => {
    addStaurosporine();
    await showWorkbench();
    await waitFor(() => expect(learnedStaurosporine()).toBeDefined());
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

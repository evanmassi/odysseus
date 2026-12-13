import { StrictMode } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchNotePanel } from './WorkbenchNotePanel';

import type { NotePart } from '@odysseus/shared-schemas';

const QUOTED: NotePart[] = [
  {
    kind: 'paragraph',
    runs: [
      { kind: 'text', text: 'Add ' },
      { kind: 'reference', name: 'Per well', id: 'v1' },
    ],
  },
];

function NoteFromStore() {
  const note = useWorkbenchStore(state => state.protocol.notes[0]);
  return <WorkbenchNotePanel note={note} />;
}

function clipboard(entries: Record<string, string> = {}) {
  const data = new Map(Object.entries(entries));
  return {
    getData: (type: string) => data.get(type) ?? '',
    setData: (type: string, value: string) => {
      data.set(type, value);
    },
    clearData: () => data.clear(),
  };
}

const noteBody = () => useWorkbenchStore.getState().protocol.notes[0].body;

async function openNoteEditor() {
  render(
    <StrictMode>
      <RestingTooltipProvider>
        <NoteFromStore />
      </RestingTooltipProvider>
    </StrictMode>
  );
  const editor = await screen.findByRole('textbox', { name: 'Note' });
  const selectAll = () => fireEvent.keyDown(editor, { key: 'a', ctrlKey: true });
  const undo = () => fireEvent.keyDown(editor, { key: 'z', ctrlKey: true });
  return { editor, selectAll, undo };
}

beforeAll(async () => {
  await import('./WorkbenchNoteEditor');
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const protocol = blankProtocol();
  protocol.values.items = [{ id: 'v1', name: 'Per well', value: '100', unit: 'µL' }];
  protocol.notes = [{ id: 'n1', title: '', body: QUOTED }];
  useWorkbenchStore.getState().openProtocol(protocol, 'test.json');
});

afterEach(() => vi.useRealTimers());

describe('the note editor', () => {
  it('keeps its undo after a quote is copied and pasted', async () => {
    const { editor, selectAll, undo } = await openNoteEditor();
    const copied = clipboard();
    selectAll();
    fireEvent.copy(editor, { clipboardData: copied });
    selectAll();
    fireEvent.paste(editor, { clipboardData: clipboard({ 'text/plain': 'Wash' }) });
    vi.advanceTimersByTime(1000);
    selectAll();
    fireEvent.paste(editor, { clipboardData: copied });
    expect(noteBody()).toEqual(QUOTED);
    undo();
    expect(noteBody()).toEqual([{ kind: 'paragraph', runs: [{ kind: 'text', text: 'Wash' }] }]);
  });

  it('copies a quote as the value it shows, up to date, in plain and rich text', async () => {
    const { editor, selectAll } = await openNoteEditor();
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.values.items[0] = { ...draft.values.items[0], value: '250' };
      })
    );
    const copied = clipboard();
    selectAll();
    fireEvent.copy(editor, { clipboardData: copied });
    expect(copied.getData('text/plain')).toBe('Add 250 µL/well');
    const rich = new DOMParser().parseFromString(copied.getData('text/html'), 'text/html');
    expect(rich.body.textContent).toBe('Add 250 µL/well');
  });

  it('keeps its undo when a quoted value is renamed elsewhere', async () => {
    const { editor, selectAll, undo } = await openNoteEditor();
    const quote = '<span contenteditable="false" data-ref="Per well|v1">Per well</span>';
    selectAll();
    fireEvent.paste(editor, {
      clipboardData: clipboard({ 'text/html': `<p>Wash, add ${quote}</p>` }),
    });
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.values.items[0] = { ...draft.values.items[0], name: 'Well vol.' };
      })
    );
    expect(noteBody()[0].runs.at(-1)).toEqual({ kind: 'reference', name: 'Well vol.', id: 'v1' });
    undo();
    expect(noteBody()).toEqual([
      {
        kind: 'paragraph',
        runs: [
          { kind: 'text', text: 'Add ' },
          { kind: 'reference', name: 'Well vol.', id: 'v1' },
        ],
      },
    ]);
  });
});

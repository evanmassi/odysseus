import { useRef } from 'react';

import { createEvent, fireEvent, render, screen } from '@testing-library/react';

import { calculateBoard } from '../../../../utils/formulas/boardCalculation';
import { noteClipboardProps } from '../../../../utils/notes/noteClipboard';
import { noteDocOf } from '../../../../utils/notes/noteDocument';

import { WorkbenchStepTextField } from './WorkbenchStepTextField';

const shiftLevel = vi.fn();
const changeText = vi.fn();

function StepField({ text }: { text: string }) {
  const rowRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={rowRef}>
      <WorkbenchStepTextField
        text={text}
        rowRef={rowRef}
        onTextChange={changeText}
        onShiftLevel={shiftLevel}
        onAddStepBelow={vi.fn()}
        onFinish={vi.fn()}
        onLeave={vi.fn()}
      />
    </div>
  );
}

function openStep(text: string) {
  render(<StepField text={text} />);
  const editor = screen.getByRole('textbox', { name: 'Step text' });
  const select = (label: string) => {
    const blank = editor.querySelector(`[data-blank="${label}"]`) as HTMLElement;
    getSelection()?.selectAllChildren(blank);
    return blank;
  };
  const pressTab = (shiftKey = false) => fireEvent.keyDown(editor, { key: 'Tab', shiftKey });
  return { editor, select, pressTab };
}

const selectedText = () => getSelection()?.toString();

beforeEach(() => vi.clearAllMocks());

describe('Tab in a step', () => {
  const SPIN = 'Spin at ‹speed› for ‹time›.';

  it('moves from an untouched blank to the next one and back, leaving the step where it is', () => {
    const { select, pressTab } = openStep(SPIN);
    select('speed');
    pressTab();
    expect(selectedText()).toBe('time');
    pressTab(true);
    expect(selectedText()).toBe('speed');
    expect(shiftLevel).not.toHaveBeenCalled();
  });

  it('moves on from a blank holding something no suggestion matches', () => {
    const { select, pressTab } = openStep(SPIN);
    select('speed').textContent = '350 × g';
    pressTab();
    expect(selectedText()).toBe('time');
    expect(shiftLevel).not.toHaveBeenCalled();
  });

  it('steps out past the last blank, then moves the step in', () => {
    const { select, pressTab } = openStep(SPIN);
    select('time');
    pressTab();
    expect(selectedText()).toBe('');
    expect(shiftLevel).not.toHaveBeenCalled();
    pressTab();
    expect(shiftLevel).toHaveBeenCalledWith(1);
  });

  it('steps out before the first blank, then moves the step out', () => {
    const { select, pressTab } = openStep(SPIN);
    select('speed');
    pressTab(true);
    expect(selectedText()).toBe('');
    expect(shiftLevel).not.toHaveBeenCalled();
    pressTab(true);
    expect(shiftLevel).toHaveBeenCalledWith(-1);
  });

  it('moves the step from its own words', () => {
    const { pressTab } = openStep(SPIN);
    pressTab();
    expect(shiftLevel).toHaveBeenCalledWith(1);
  });
});

const typeThroughBrowser = (editor: HTMLElement) => {
  document.execCommand = vi.fn((command: string, _hasUi?: boolean, html = '') => {
    const range = getSelection()?.getRangeAt(0);
    range?.deleteContents();
    if (command === 'insertHTML') range?.insertNode(range.createContextualFragment(html));
    fireEvent.input(editor);
    return true;
  });
};

describe('dragging text into a step', () => {
  const drop = (
    editor: HTMLElement,
    at: { node: Node | null; offset: number },
    entries: Record<string, string>
  ) => {
    typeThroughBrowser(editor);
    document.caretPositionFromPoint = () => ({ offsetNode: at.node, offset: at.offset }) as never;
    const event = createEvent.drop(editor, {
      dataTransfer: { getData: (type: string) => entries[type] ?? '' },
    });
    fireEvent(editor, event);
    expect(event.defaultPrevented).toBe(true);
  };
  afterEach(() => Reflect.deleteProperty(document, 'caretPositionFromPoint'));

  it('takes the words without their formatting, where they are let go', () => {
    const { editor } = openStep('Then spin.');
    drop(
      editor,
      { node: editor.firstChild, offset: 5 },
      { 'text/html': '<h2>Wash <b>cells</b></h2>', 'text/plain': 'Wash cells ' }
    );
    expect(changeText).toHaveBeenLastCalledWith('Then Wash cells spin.');
    expect(editor.querySelector('b, h2')).toBeNull();
  });

  it('moves words dragged within the step instead of copying them', () => {
    const { editor } = openStep('Wash, spin, dry.');
    const words = editor.firstChild as Text;
    getSelection()?.setBaseAndExtent(words, 0, words, 6);
    fireEvent.dragStart(editor);
    drop(editor, { node: words, offset: 12 }, { 'text/plain': 'Wash, ' });
    expect(changeText).toHaveBeenLastCalledWith('spin, Wash, dry.');
  });

  it('leaves words let go on themselves where they were', () => {
    const { editor } = openStep('Wash, spin, dry.');
    const words = editor.firstChild as Text;
    getSelection()?.setBaseAndExtent(words, 0, words, 6);
    fireEvent.dragStart(editor);
    drop(editor, { node: words, offset: 3 }, { 'text/plain': 'Wash, ' });
    expect(document.execCommand).not.toHaveBeenCalled();
  });

  it('puts words let go on a quote beside it, not inside it', () => {
    const { editor } = openStep('{PBS} now.');
    const quote = editor.querySelector('[data-ref]');
    drop(editor, { node: quote?.firstChild ?? null, offset: 0 }, { 'text/plain': 'with ' });
    expect(changeText).toHaveBeenLastCalledWith('{PBS}with  now.');
  });
});

describe('pasting into a step', () => {
  const QUOTE = '<span contenteditable="false" data-ref="PBS|pbs" title="PBS">PBS</span>';
  const BLANK = '<span data-blank="times">times</span>';

  const paste = (text: string, entries: Record<string, string>) => {
    const { editor } = openStep(text);
    typeThroughBrowser(editor);
    fireEvent.paste(editor, {
      clipboardData: { getData: (type: string) => entries[type] ?? '' },
    });
    return editor;
  };

  it('takes the words without their formatting, lines joined by a space', () => {
    const editor = paste('Then ', {
      'text/html': '<h2>Wash <b>cells</b></h2><p>Spin [x] 5 min</p>',
      'text/plain': 'Wash cells\r\n\r\n  Spin [x]\t5 min\n',
    });
    expect(changeText).toHaveBeenLastCalledWith('Then Wash cells Spin [x] 5 min');
    expect(editor.querySelector('b, h2, p')).toBeNull();
  });

  it('keeps quotes and blanks copied from another step', () => {
    paste('Then ', {
      'text/html': `<html><body>\n<!--StartFragment-->Wash ${BLANK} with ${QUOTE} &amp; spin<!--EndFragment-->\n</body></html>`,
      'text/plain': 'Wash times with PBS & spin',
    });
    expect(changeText).toHaveBeenLastCalledWith('Then Wash ‹times› with {PBS|pbs} & spin');
  });

  it('keeps a quote copied from a note, its paragraphs joined by a space', () => {
    const note = noteDocOf([
      {
        kind: 'paragraph',
        runs: [
          { kind: 'text', text: 'Wash with ', isBold: true },
          { kind: 'reference', name: 'PBS', id: 'pbs' },
        ],
      },
      { kind: 'paragraph', runs: [{ kind: 'text', text: 'Spin' }] },
    ]);
    const { clipboardSerializer } = noteClipboardProps(() => calculateBoard([]));
    const copied = document.createElement('div');
    copied.append(clipboardSerializer?.serializeFragment(note.content) ?? '');
    paste('Then ', { 'text/html': copied.innerHTML, 'text/plain': 'Wash with PBS\n\nSpin' });
    expect(changeText).toHaveBeenLastCalledWith('Then Wash with {PBS|pbs} Spin');
  });

  it('takes the words of a web page that marks its own parts with data-ref', () => {
    paste('Use ', {
      'text/html': '<p data-ref="item-42">BD Pharmingen</p><p>Cat. 555</p>',
      'text/plain': 'BD Pharmingen\n\nCat. 555',
    });
    expect(changeText).toHaveBeenLastCalledWith('Use BD Pharmingen Cat. 555');
  });

  it('leaves the step alone when the clipboard holds no words', () => {
    paste('Then ', { 'text/html': '<img src="data:,">' });
    expect(document.execCommand).not.toHaveBeenCalled();
  });
});

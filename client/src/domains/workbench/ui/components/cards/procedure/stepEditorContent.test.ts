import { calculateBoard } from '../../../../utils/formulas/boardCalculation';
import { referenceParts } from '../../../../utils/formulas/nameReferences';
import { quoteNode } from '../../quotes/quoteNode';

import {
  fillBlank,
  fillEditor,
  jumpToNextBlank,
  readEditor,
  replaceTypedReference,
  typedReferenceAtCaret,
} from './stepEditorContent';

const board = calculateBoard([
  { kind: 'value', id: 'v1', name: 'Spin time', value: '5', unit: 'min' },
]);

function editorWith(text: string, caret: number) {
  const editor = document.createElement('div');
  editor.textContent = text;
  document.body.append(editor);
  const range = document.createRange();
  range.setStart(editor.firstChild as Text, caret);
  range.collapse(true);
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(range);
  return editor;
}

describe('a name chip', () => {
  it('shows a per-well calculation per well', () => {
    const perWell = calculateBoard([
      { kind: 'calculation', id: 'c1', name: 'Raji vol./well', formula: '25 µL × 2', unit: 'µL' },
    ]);
    expect(quoteNode({ name: 'Raji vol./well' }, perWell).textContent).toBe('50 µL/well');
  });
});

describe('filling a blank', () => {
  const blankIn = (editor: HTMLElement, label: string) =>
    editor.querySelector(`[data-blank="${label}"]`) as HTMLElement;

  const fillLastOf = (typedLabel: string | undefined) => {
    const editor = editorWith('-', 0);
    fillEditor(editor, 'Spin at ‹speed› for ‹time›.', board);
    if (typedLabel) blankIn(editor, typedLabel).textContent = '350 × g';
    fillBlank(blankIn(editor, 'time'), { text: '5 min' }, board);
    jumpToNextBlank(editor);
    return getSelection()?.toString();
  };

  it('goes back for a blank that was skipped', () => {
    expect(fillLastOf(undefined)).toBe('speed');
  });

  it('never selects what was typed in an earlier blank', () => {
    expect(fillLastOf('speed')).toBe('');
  });
});

describe('typed references', () => {
  it('reads what follows an open brace before the caret', () => {
    expect(typedReferenceAtCaret(editorWith('Spin for {spi', 13))).toBe('spi');
    expect(typedReferenceAtCaret(editorWith('Spin for {spi', 9))).toBeUndefined();
    expect(typedReferenceAtCaret(editorWith('Spin {a} for', 12))).toBeUndefined();
  });

  it('swaps the typed brace for the picked name', () => {
    const editor = editorWith('Spin for {spi', 13);
    replaceTypedReference(editor, 'Spin time', board);
    expect(readEditor(editor)).toBe('Spin for {Spin time} ');
  });

  it('quotes a picked name holding the characters a quote is written with', () => {
    for (const name of ['IL-2|IL-15', 'Mix {A}']) {
      const editor = editorWith('Add {', 5);
      replaceTypedReference(editor, name, board);
      expect(referenceParts(readEditor(editor))).toContainEqual({ kind: 'reference', name });
    }
  });
});

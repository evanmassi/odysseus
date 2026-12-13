import { describeName } from '../../../../utils/formulas/nameDisplay';
import {
  REFERENCE_ATTRIBUTE,
  REFERENCE_ELEMENT,
  referenceBody,
  type NameReference,
} from '../../../../utils/formulas/nameReferences';
import { parseStepTemplate } from '../../../../utils/steps/stepTemplate';

import { referenceToneClass } from './stepReferenceTone';

import type { SolvedBoard } from '../../../../utils/formulas/boardCalculation';
import type { BlankOption } from '../../../../utils/steps/stepPresets';

const BLANK_ATTRIBUTE = 'data-blank';
const QUOTE_OR_BLANK = `${REFERENCE_ELEMENT}, [${BLANK_ATTRIBUTE}]`;
const LINES = 'p, li, h1, h2, h3, h4, h5, h6, div, br';
const NO_BREAK_SPACES = new RegExp(String.fromCharCode(0xa0), 'g');
const TYPED_REFERENCE = /\{([^{}]*)$/;
const OUTER_LINE_BREAKS = /^[\r\n]+|[\r\n]+$/g;
const INNER_LINE_BREAKS = /\s*[\r\n\t]+\s*/g;

const CHIP = 'cursor-default select-all border-b border-dotted border-primary/70';
const BLANK_SLOT = 'border-b border-dashed border-warning-text/75 bg-warning-text/[0.12] px-0.5';

export function chipNode(reference: NameReference, board: SolvedBoard): HTMLSpanElement {
  const display = describeName(board, reference);
  const chip = document.createElement('span');
  chip.className = `${CHIP} ${referenceToneClass(display)}`;
  chip.contentEditable = 'false';
  chip.setAttribute(REFERENCE_ATTRIBUTE, referenceBody(reference));
  chip.title = reference.name;
  chip.textContent = display.text;
  return chip;
}

function slotNode(label: string): HTMLSpanElement {
  const slot = document.createElement('span');
  slot.className = BLANK_SLOT;
  slot.setAttribute(BLANK_ATTRIBUTE, label);
  slot.textContent = label;
  return slot;
}

const templateNodes = (text: string, board: SolvedBoard): Node[] =>
  parseStepTemplate(text).map(part => {
    if (part.kind === 'reference') return chipNode(part, board);
    if (part.kind === 'blank') return slotNode(part.label);
    return document.createTextNode(part.text);
  });

function select(range: Range) {
  const selection = getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function selectContents(node: Node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  select(range);
}

function caretRange(editor: HTMLElement): Range {
  const selection = getSelection();
  if (selection?.rangeCount) {
    const range = selection.getRangeAt(0);
    if (editor.contains(range.startContainer)) return range;
  }
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  return range;
}

const closestTo = (node: Node, selector: string): HTMLElement | null | undefined =>
  (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(selector);

const blanksIn = (editor: HTMLElement) => [
  ...editor.querySelectorAll<HTMLElement>(`[${BLANK_ATTRIBUTE}]`),
];

export const blankLabel = (blank: HTMLElement): string => blank.getAttribute(BLANK_ATTRIBUTE) ?? '';

function isUntouched(blank: HTMLElement): boolean {
  const shown = (blank.textContent ?? '').trim();
  return !shown || shown === blankLabel(blank);
}

export function fillEditor(editor: HTMLElement, text: string, board: SolvedBoard) {
  editor.replaceChildren(...templateNodes(text, board));
}

export function readEditor(node: Node): string {
  return [...node.childNodes]
    .map(child => {
      if (child.nodeType === Node.TEXT_NODE) return child.textContent ?? '';
      if (!(child instanceof HTMLElement)) return '';
      const reference = child.getAttribute(REFERENCE_ATTRIBUTE);
      if (reference) return `{${reference}}`;
      const isOpenBlank = child.hasAttribute(BLANK_ATTRIBUTE) && isUntouched(child);
      if (isOpenBlank) return `‹${blankLabel(child)}›`;
      return child.nodeName === 'BR' ? '' : readEditor(child);
    })
    .join('')
    .replace(NO_BREAK_SPACES, ' ');
}

export function placeCaretAtEnd(editor: HTMLElement) {
  editor.focus();
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  select(range);
}

export function placeCaretAtPoint(editor: HTMLElement, x: number, y: number) {
  const caretPosition = document.caretPositionFromPoint?.(x, y);
  const range = caretPosition ? document.createRange() : document.caretRangeFromPoint?.(x, y);
  if (caretPosition && range) range.setStart(caretPosition.offsetNode, caretPosition.offset);
  if (!range || !editor.contains(range.startContainer)) return;
  const quote = closestTo(range.startContainer, `[${REFERENCE_ATTRIBUTE}]`);
  if (quote) {
    const { left, width } = quote.getBoundingClientRect();
    if (x < left + width / 2) range.setStartBefore(quote);
    else range.setStartAfter(quote);
    range.collapse(true);
  }
  select(range);
}

export function insertReference(editor: HTMLElement, name: string, board: SolvedBoard) {
  const range = caretRange(editor);
  range.deleteContents();
  const { startContainer, startOffset } = range;
  const charBefore =
    startContainer.nodeType === Node.TEXT_NODE
      ? (startContainer.textContent ?? '')[startOffset - 1]
      : '';
  const spaceAfter = document.createTextNode(' ');
  range.insertNode(spaceAfter);
  range.insertNode(chipNode({ name }, board));
  if (charBefore && /\S/.test(charBefore)) range.insertNode(document.createTextNode(' '));
  range.setStartAfter(spaceAfter);
  range.collapse(true);
  select(range);
}

export function insertTemplate(editor: HTMLElement, text: string, board: SolvedBoard) {
  const range = caretRange(editor);
  range.deleteContents();
  const existing = editor.textContent ?? '';
  const fragment = document.createDocumentFragment();
  if (existing.trim() && !/\s$/.test(existing)) fragment.append(' ');
  fragment.append(...templateNodes(text, board));
  range.insertNode(fragment);
  const firstBlank = blanksIn(editor)[0];
  if (firstBlank) selectContents(firstBlank);
}

function pastedTemplate(clipboard: DataTransfer): string {
  const copied = new DOMParser().parseFromString(clipboard.getData('text/html'), 'text/html').body;
  const hasQuotes = !!copied.querySelector(QUOTE_OR_BLANK);
  for (const block of copied.querySelectorAll(LINES)) block.after('\n');
  return (hasQuotes ? readEditor(copied) : clipboard.getData('text/plain'))
    .replace(OUTER_LINE_BREAKS, '')
    .replace(INNER_LINE_BREAKS, ' ');
}

export function pasteIntoEditor(clipboard: DataTransfer, board: SolvedBoard) {
  const template = pastedTemplate(clipboard);
  if (!template) return;
  const pasted = document.createElement('div');
  fillEditor(pasted, template, board);
  // PITFALL: Ctrl+Z can't undo nodes placed by hand, only what the browser's own insert commands put in.
  document.execCommand('insertHTML', false, pasted.innerHTML);
}

export function dropIntoEditor(
  editor: HTMLElement,
  { dataTransfer, clientX, clientY, ctrlKey }: DragEvent,
  isOwnText: boolean,
  board: SolvedBoard
) {
  if (!dataTransfer) return;
  const dragged = isOwnText && !ctrlKey ? caretInside(editor) : undefined;
  editor.focus();
  placeCaretAtPoint(editor, clientX, clientY);
  const dropPoint = caretInside(editor);
  if (dragged && dropPoint) {
    select(dragged);
    if (dragged.isPointInRange(dropPoint.startContainer, dropPoint.startOffset)) return;
    document.execCommand('delete');
    select(dropPoint);
  }
  pasteIntoEditor(dataTransfer, board);
}

export function jumpToNextBlank(editor: HTMLElement) {
  const blanks = blanksIn(editor);
  const selection = getSelection();
  const caret = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
  const isAhead = (blank: HTMLElement) =>
    !caret || (!blank.contains(caret.startContainer) && caret.comparePoint(blank, 0) === 1);
  const next = blanks.find(isAhead) ?? blanks.find(isUntouched);
  if (next) selectContents(next);
}

export function moveFromBlank(editor: HTMLElement, shift: 1 | -1): boolean {
  const blank = blankAtCaret(editor);
  if (!blank) return false;
  const blanks = blanksIn(editor);
  const next = blanks[blanks.indexOf(blank) + shift];
  if (next) {
    selectContents(next);
    return true;
  }
  const beside = document.createRange();
  if (shift > 0) beside.setStartAfter(blank);
  else beside.setStartBefore(blank);
  select(beside);
  return true;
}

export function blankAtCaret(editor: HTMLElement): HTMLElement | undefined {
  const node = getSelection()?.anchorNode;
  if (!node) return undefined;
  const blank = closestTo(node, `[${BLANK_ATTRIBUTE}]`);
  return blank && editor.contains(blank) ? blank : undefined;
}

export function fillBlank(blank: HTMLElement, option: BlankOption, board: SolvedBoard) {
  const filled = option.name
    ? chipNode({ name: option.name }, board)
    : document.createTextNode(option.text);
  blank.replaceWith(filled);
  const caret = document.createRange();
  caret.setStartAfter(filled);
  select(caret);
}

export function caretInside(editor: HTMLElement): Range | undefined {
  const selection = getSelection();
  if (!selection?.rangeCount) return undefined;
  const range = selection.getRangeAt(0);
  return editor.contains(range.startContainer) ? range.cloneRange() : undefined;
}

export function restoreCaret(editor: HTMLElement, range: Range | undefined) {
  editor.focus();
  if (range && editor.contains(range.startContainer)) select(range);
}

function typedReferenceRange(editor: HTMLElement): Range | undefined {
  const selection = getSelection();
  const node = selection?.anchorNode;
  if (!selection?.isCollapsed || node?.nodeType !== Node.TEXT_NODE || !editor.contains(node)) {
    return undefined;
  }
  if (blankAtCaret(editor)) return undefined;
  const offset = selection.anchorOffset;
  const typed = TYPED_REFERENCE.exec((node.textContent ?? '').slice(0, offset));
  if (!typed) return undefined;
  const range = document.createRange();
  range.setStart(node, offset - typed[0].length);
  range.setEnd(node, offset);
  return range;
}

export const typedReferenceAtCaret = (editor: HTMLElement): string | undefined =>
  typedReferenceRange(editor)?.toString().slice(1);

export function replaceTypedReference(editor: HTMLElement, name: string, board: SolvedBoard) {
  const range = typedReferenceRange(editor);
  if (!range) return;
  select(range);
  insertReference(editor, name, board);
}

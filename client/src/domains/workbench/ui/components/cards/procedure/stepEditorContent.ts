import { describeName } from '../../../../utils/formulas/nameDisplay';
import { referenceBody, type NameReference } from '../../../../utils/formulas/nameReferences';
import { parseStepTemplate } from '../../../../utils/steps/stepTemplate';

import { referenceToneClass } from './stepReferenceTone';

import type { SolvedBoard } from '../../../../utils/formulas/boardCalculation';
import type { BlankOption } from '../../../../utils/steps/stepPresets';

const REFERENCE_ATTRIBUTE = 'data-ref';
const BLANK_ATTRIBUTE = 'data-blank';
const NO_BREAK_SPACES = new RegExp(String.fromCharCode(0xa0), 'g');
const TYPED_REFERENCE = /\{([^{}]*)$/;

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

const blanksIn = (editor: HTMLElement) => [
  ...editor.querySelectorAll<HTMLElement>(`[${BLANK_ATTRIBUTE}]`),
];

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
      const blank = child.getAttribute(BLANK_ATTRIBUTE);
      const shown = (child.textContent ?? '').trim();
      if (blank !== null && (shown === blank || !shown)) return `‹${blank}›`;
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
  if (range && editor.contains(range.startContainer)) select(range);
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

export function jumpToNextBlank(editor: HTMLElement) {
  const blanks = blanksIn(editor);
  if (!blanks.length) return;
  const selection = getSelection();
  const caret = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
  const isAhead = (blank: HTMLElement) =>
    !caret || (!blank.contains(caret.startContainer) && caret.comparePoint(blank, 0) === 1);
  selectContents(blanks.find(isAhead) ?? blanks[0]);
}

export function blankAtCaret(editor: HTMLElement): HTMLElement | undefined {
  const node = getSelection()?.anchorNode;
  if (!node) return undefined;
  const element = node instanceof Element ? node : node.parentElement;
  const blank = element?.closest<HTMLElement>(`[${BLANK_ATTRIBUTE}]`);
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

export const blankLabel = (blank: HTMLElement): string => blank.getAttribute(BLANK_ATTRIBUTE) ?? '';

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

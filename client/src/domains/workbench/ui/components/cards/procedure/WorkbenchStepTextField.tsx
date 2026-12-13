import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';

import { withGreekLetters } from '@odysseus/shared-schemas';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { quoteOptions, type QuoteOption } from '../../../../utils/formulas/quoteOptions';
import { blankOptions } from '../../../../utils/steps/stepPresets';
import { WorkbenchQuoteSuggestionList } from '../../quotes/WorkbenchQuoteSuggestionList';
import { useInsertTarget } from '../../tray/useInsertTarget';

import {
  blankAtCaret,
  blankLabel,
  caretInside,
  dropIntoEditor,
  fillBlank,
  fillEditor,
  insertReference,
  insertTemplate,
  jumpToNextBlank,
  moveFromBlank,
  pasteIntoEditor,
  placeCaretAtEnd,
  placeCaretAtPoint,
  readEditor,
  replaceTypedReference,
  restoreCaret,
  typedReferenceAtCaret,
} from './stepEditorContent';

import type { TrayInsertion } from '../../tray/insertTrayStore';

interface WorkbenchStepTextFieldProps {
  text: string;
  rowRef: RefObject<HTMLElement>;
  onTextChange: (text: string) => void;
  onShiftLevel: (shift: 1 | -1) => void;
  onAddStepBelow: () => void;
  onFinish: () => void;
  onLeave: () => void;
}

interface Suggestions {
  kind: 'blank' | 'reference';
  anchor: HTMLElement;
  options: QuoteOption[];
  activeIndex: number;
}

export function WorkbenchStepTextField({
  text,
  rowRef,
  onTextChange,
  onShiftLevel,
  onAddStepBelow,
  onFinish,
  onLeave,
}: WorkbenchStepTextFieldProps) {
  const board = useWorkbenchStore(state => state.board);
  const editorRef = useRef<HTMLDivElement>(null);
  const initialText = useRef(text);
  const latestBoard = useRef(board);
  latestBoard.current = board;
  const lastCaret = useRef<Range>();
  const isDraggingOwnText = useRef(false);
  const [suggestions, setSuggestions] = useState<Suggestions>();

  const commit = () => {
    if (editorRef.current) onTextChange(readEditor(editorRef.current));
  };

  const insert = (insertion: TrayInsertion) => {
    const editor = editorRef.current;
    if (!editor) return;
    if (document.activeElement !== editor) restoreCaret(editor, lastCaret.current);
    if (insertion.kind === 'name') insertReference(editor, insertion.name, board);
    else if (insertion.kind === 'preset') insertTemplate(editor, insertion.text, board);
    else return;
    commit();
  };

  const { onFocus, onBlur } = useInsertTarget({
    mode: 'step',
    anchorRef: rowRef,
    insert,
    placeCaretAt: (x, y) => {
      if (editorRef.current) placeCaretAtPoint(editorRef.current, x, y);
    },
    onLeave,
  });

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    fillEditor(editor, initialText.current, latestBoard.current);
    placeCaretAtEnd(editor);
  }, []);

  useEffect(() => {
    const showSuggestions = () => {
      const editor = editorRef.current;
      if (!editor || document.activeElement !== editor) {
        setSuggestions(undefined);
        return;
      }
      lastCaret.current = caretInside(editor) ?? lastCaret.current;
      const blank = blankAtCaret(editor);
      if (blank) {
        const label = blankLabel(blank);
        const typed = blank.textContent ?? '';
        const options = blankOptions(latestBoard.current, label, typed);
        const isTyped = typed.trim() !== label;
        setSuggestions(
          options.length
            ? { kind: 'blank', anchor: blank, options, activeIndex: isTyped ? 0 : -1 }
            : undefined
        );
        return;
      }
      const typedReference = typedReferenceAtCaret(editor);
      const options =
        typedReference === undefined ? [] : quoteOptions(latestBoard.current, typedReference);
      setSuggestions(
        options.length ? { kind: 'reference', anchor: editor, options, activeIndex: 0 } : undefined
      );
    };
    document.addEventListener('selectionchange', showSuggestions);
    return () => document.removeEventListener('selectionchange', showSuggestions);
  }, []);

  const pickOption = (option: QuoteOption) => {
    const editor = editorRef.current;
    if (!editor || !suggestions) return;
    if (suggestions.kind === 'blank') fillBlank(suggestions.anchor, option, board);
    else if (option.name) replaceTypedReference(editor, option.name, board);
    setSuggestions(undefined);
    commit();
    if (suggestions.kind === 'blank') jumpToNextBlank(editor);
  };

  const steerSuggestions = (event: KeyboardEvent<HTMLDivElement>): boolean => {
    if (!suggestions) return false;
    const { options, activeIndex } = suggestions;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = Math.max(0, Math.min(options.length - 1, activeIndex + step));
      setSuggestions({ ...suggestions, activeIndex: next });
      return true;
    }
    if ((event.key === 'Enter' || event.key === 'Tab') && activeIndex >= 0) {
      pickOption(options[activeIndex]);
      return true;
    }
    if (event.key === 'Escape') {
      setSuggestions(undefined);
      return true;
    }
    return false;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (steerSuggestions(event)) {
      event.preventDefault();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const shift = event.shiftKey ? -1 : 1;
      if (!moveFromBlank(event.currentTarget, shift)) onShiftLevel(shift);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) {
        onAddStepBelow();
        return;
      }
      onFinish();
      event.currentTarget.blur();
    }
  };

  return (
    <>
      <div
        ref={editorRef}
        role="textbox"
        tabIndex={0}
        aria-label="Step text"
        aria-multiline="false"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        data-placeholder="Write the step"
        className="inline-edit-field min-h-[21px] whitespace-pre-wrap leading-normal empty:before:italic empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)] data-[drop-ok]:shadow-[var(--input-focus-shadow),0_0_0_2px_hsl(var(--primary)/0.55)]"
        onInput={commit}
        onKeyDown={handleKeyDown}
        onPaste={event => {
          event.preventDefault();
          pasteIntoEditor(event.clipboardData, board);
        }}
        onDragStart={() => {
          isDraggingOwnText.current = true;
        }}
        onDragEnd={() => {
          isDraggingOwnText.current = false;
        }}
        onDrop={event => {
          event.preventDefault();
          dropIntoEditor(event.currentTarget, event.nativeEvent, isDraggingOwnText.current, board);
          isDraggingOwnText.current = false;
        }}
        onFocus={onFocus}
        onBlur={event => {
          setSuggestions(undefined);
          onBlur(event);
          const editor = editorRef.current;
          if (!editor) return;
          const typed = readEditor(editor);
          const converted = withGreekLetters(typed);
          if (converted === typed) return;
          fillEditor(editor, converted, board);
          onTextChange(converted);
        }}
      />
      {suggestions && (
        <WorkbenchQuoteSuggestionList
          anchor={suggestions.anchor}
          options={suggestions.options}
          activeIndex={suggestions.activeIndex}
          onPick={pickOption}
        />
      )}
    </>
  );
}

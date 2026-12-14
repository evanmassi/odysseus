import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { baseKeymap, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { splitListItem } from 'prosemirror-schema-list';
import { EditorState, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import 'prosemirror-view/style/prosemirror.css';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { findReferenced, type SolvedBoard } from '../../../../utils/formulas/boardCalculation';
import { quoteOptions, type QuoteOption } from '../../../../utils/formulas/quoteOptions';
import { noteClipboardProps } from '../../../../utils/notes/noteClipboard';
import { noteBodyOf, noteDocOf, withNoteBody } from '../../../../utils/notes/noteDocument';
import { formatCommand, type NoteFormat } from '../../../../utils/notes/noteFormatting';
import {
  moveListItemIn,
  moveListItemOut,
  noteBackspace,
  noteDelete,
} from '../../../../utils/notes/noteListKeys';
import {
  quoteAtCaret,
  quoteInPlaceOf,
  typedQuoteAt,
  type TypedQuote,
} from '../../../../utils/notes/noteQuotes';
import { NOTE_MARKS, NOTE_NODES, quotedReference } from '../../../../utils/notes/noteSchema';
import { quoteNode } from '../../quotes/quoteNode';
import { WorkbenchQuoteSuggestionList } from '../../quotes/WorkbenchQuoteSuggestionList';
import { useInsertTrayStore, type TrayInsertion } from '../../tray/insertTrayStore';
import { useInsertTarget } from '../../tray/useInsertTarget';
import { WorkbenchTrayToggleButton } from '../../tray/WorkbenchTrayToggleButton';

import { WorkbenchNoteFormatBar } from './WorkbenchNoteFormatBar';

import type { NameReference } from '../../../../utils/formulas/nameReferences';
import type { NotePart } from '@odysseus/shared-schemas';
import type { Node as NoteNode } from 'prosemirror-model';

interface WorkbenchNoteEditorProps {
  body: readonly NotePart[];
  emptyState: ReactNode;
  onChange: (body: NotePart[]) => void;
}

interface Suggestions {
  quote: TypedQuote;
  anchor: HTMLElement;
  options: QuoteOption[];
  activeIndex: number;
}

const NOTE_TEXT = [
  'min-h-[11rem] px-3 py-2 text-body-sm leading-relaxed text-foreground outline-none',
  '[&_p]:my-1 [&_strong]:font-semibold',
  '[&_h3]:mb-1 [&_h3]:mt-3 [&_h3:first-child]:mt-1 [&_h3]:font-mono [&_h3]:text-label-xs [&_h3]:font-semibold [&_h3]:uppercase [&_h3]:tracking-meta [&_h3]:text-foreground/80',
  '[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5',
  'data-[drop-ok]:shadow-[var(--input-focus-shadow),0_0_0_2px_hsl(var(--primary)/0.55)]',
  '[&_li_ol]:list-[lower-alpha] [&_li_li_ol]:list-[lower-roman]',
].join(' ');

const PLUGINS = [
  history(),
  keymap({
    'Mod-b': toggleMark(NOTE_MARKS.bold),
    'Mod-i': toggleMark(NOTE_MARKS.italic),
    'Mod-z': undo,
    'Shift-Mod-z': redo,
    'Mod-y': redo,
    Enter: splitListItem(NOTE_NODES.listItem),
    Tab: moveListItemIn,
    'Shift-Tab': moveListItemOut,
    Backspace: noteBackspace,
    Delete: noteDelete,
    Escape: (_state, _dispatch, view) => {
      view?.dom.blur();
      return true;
    },
  }),
  keymap(baseKeymap),
];

function referenceTo(board: SolvedBoard, name: string): NameReference {
  const entry = findReferenced(board, { name });
  return entry ? { name: entry.name, id: entry.id } : { name };
}

function caretBlockOf(view: EditorView): HTMLElement | null {
  const { node } = view.domAtPos(view.state.selection.$from.start());
  return node instanceof HTMLElement ? node : null;
}

const quoteViews = (board: SolvedBoard) => ({
  reference: (quote: NoteNode) => ({ dom: quoteNode(quotedReference(quote), board) }),
});

export function WorkbenchNoteEditor({ body, emptyState, onChange }: WorkbenchNoteEditorProps) {
  const board = useWorkbenchStore(state => state.board);
  const mountRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>();
  const initialBody = useRef(body);
  const emittedBody = useRef(JSON.stringify(body));
  const latest = useRef({ board, onChange });
  const suggestionsRef = useRef<Suggestions>();
  const caretBlockRef = useRef<HTMLElement | null>(null);
  const [editorState, setEditorState] = useState<EditorState>();
  const [suggestions, setSuggestions] = useState<Suggestions>();

  useEffect(() => {
    latest.current = { board, onChange };
  });

  const showSuggestions = (next: Suggestions | undefined) => {
    suggestionsRef.current = next;
    setSuggestions(next);
  };

  const refreshSuggestions = (view: EditorView) => {
    const quote = view.hasFocus() ? typedQuoteAt(view.state) : undefined;
    const options = quote ? quoteOptions(latest.current.board, quote.typed) : [];
    const block = caretBlockOf(view);
    if (!quote || !options.length || !block) {
      showSuggestions(undefined);
      return;
    }
    const previous = suggestionsRef.current;
    const isSameQuote = previous?.quote.from === quote.from;
    showSuggestions({
      quote,
      anchor: block,
      options,
      activeIndex: isSameQuote ? Math.min(previous.activeIndex, options.length - 1) : 0,
    });
  };

  const pick = (option: QuoteOption) => {
    const view = viewRef.current;
    const current = suggestionsRef.current;
    if (!view || !current || !option.name) return;
    const reference = referenceTo(latest.current.board, option.name);
    view.dispatch(quoteInPlaceOf(view.state, current.quote, reference));
    showSuggestions(undefined);
    view.focus();
  };

  const steerSuggestions = (event: KeyboardEvent): boolean => {
    const current = suggestionsRef.current;
    if (!current) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = Math.max(0, Math.min(current.options.length - 1, current.activeIndex + step));
      showSuggestions({ ...current, activeIndex: next });
      return true;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      pick(current.options[current.activeIndex]);
      return true;
    }
    if (event.key === 'Escape') {
      showSuggestions(undefined);
      return true;
    }
    return false;
  };

  const insertFromTray = (insertion: TrayInsertion) => {
    const view = viewRef.current;
    if (!view || insertion.kind !== 'name') return;
    const reference = referenceTo(latest.current.board, insertion.name);
    view.dispatch(quoteAtCaret(view.state, reference));
    view.focus();
  };

  const placeCaretAt = (x: number, y: number) => {
    const view = viewRef.current;
    const at = view?.posAtCoords({ left: x, top: y });
    if (!view || !at) return;
    const { doc, tr } = view.state;
    view.dispatch(tr.setSelection(TextSelection.near(doc.resolve(at.pos))));
  };

  const trayTarget = useInsertTarget({
    mode: 'note',
    anchorRef: caretBlockRef,
    insert: insertFromTray,
    placeCaretAt,
  });
  const isTrayTarget = useInsertTrayStore(
    state => !!state.target && state.target.element === viewRef.current?.dom
  );

  const keepTrayAtCaret = (view: EditorView) => {
    const block = caretBlockOf(view);
    if (!view.hasFocus() || block === caretBlockRef.current) return;
    caretBlockRef.current = block;
    trayTarget.onFocus({ currentTarget: view.dom });
  };

  const handleFocus = (view: EditorView) => {
    caretBlockRef.current = caretBlockOf(view);
    trayTarget.onFocus({ currentTarget: view.dom });
  };

  const handleBlur = (view: EditorView, relatedTarget: EventTarget | null) => {
    refreshSuggestions(view);
    trayTarget.onBlur({ currentTarget: view.dom, relatedTarget });
  };

  const handlers = {
    refreshSuggestions,
    steerSuggestions,
    keepTrayAtCaret,
    handleFocus,
    handleBlur,
  };
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useLayoutEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const view = new EditorView(mount, {
      state: EditorState.create({ doc: noteDocOf(initialBody.current), plugins: PLUGINS }),
      nodeViews: quoteViews(latest.current.board),
      ...noteClipboardProps(() => latest.current.board),
      attributes: {
        role: 'textbox',
        'aria-label': 'Note',
        'aria-multiline': 'true',
        class: NOTE_TEXT,
      },
      dispatchTransaction(transaction) {
        const next = view.state.apply(transaction);
        view.updateState(next);
        setEditorState(next);
        if (transaction.docChanged) {
          const nextBody = noteBodyOf(next.doc);
          emittedBody.current = JSON.stringify(nextBody);
          latest.current.onChange(nextBody);
        }
        handlersRef.current.refreshSuggestions(view);
        handlersRef.current.keepTrayAtCaret(view);
      },
      handleKeyDown: (_view, event) => handlersRef.current.steerSuggestions(event),
      handleDOMEvents: {
        focus: () => {
          handlersRef.current.handleFocus(view);
          return false;
        },
        blur: (_view, event) => {
          handlersRef.current.handleBlur(view, event.relatedTarget);
          return false;
        },
      },
    });
    viewRef.current = view;
    setEditorState(view.state);
    return () => {
      view.destroy();
      viewRef.current = undefined;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    const incoming = JSON.stringify(body);
    if (!view || incoming === emittedBody.current) return;
    emittedBody.current = incoming;
    const next = withNoteBody(view.state, body);
    view.updateState(next);
    setEditorState(next);
  }, [body]);

  useEffect(() => {
    viewRef.current?.setProps({ nodeViews: quoteViews(board) });
  }, [board]);

  const format = (chosen: NoteFormat) => {
    const view = viewRef.current;
    if (!view) return;
    formatCommand(chosen)(view.state, view.dispatch);
    view.focus();
  };

  const hasText = body.length > 0;

  return (
    <div className="flex flex-col">
      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
          hasText ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="overflow-hidden">
          {editorState && (
            <WorkbenchNoteFormatBar
              state={editorState}
              trailing={isTrayTarget && <WorkbenchTrayToggleButton mode="note" />}
              onFormat={format}
            />
          )}
        </div>
      </div>
      <div className="relative">
        <div ref={mountRef} />
        {!hasText && <div className="pointer-events-none absolute inset-0">{emptyState}</div>}
      </div>
      {suggestions && (
        <WorkbenchQuoteSuggestionList
          anchor={suggestions.anchor}
          options={suggestions.options}
          activeIndex={suggestions.activeIndex}
          onPick={pick}
        />
      )}
    </div>
  );
}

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
import { noteBodyOf, noteDocOf } from '../../../../utils/notes/noteDocument';
import { formatCommand, type NoteFormat } from '../../../../utils/notes/noteFormatting';
import {
  moveListItemIn,
  moveListItemOut,
  noteBackspace,
  noteDelete,
} from '../../../../utils/notes/noteListKeys';
import { quoteInPlaceOf, typedQuoteAt, type TypedQuote } from '../../../../utils/notes/noteQuotes';
import { NOTE_MARKS, NOTE_NODES } from '../../../../utils/notes/noteSchema';
import { referenceOptions, type BlankOption } from '../../../../utils/steps/stepPresets';
import { chipNode } from '../procedure/stepEditorContent';
import { WorkbenchStepSuggestionList } from '../procedure/WorkbenchStepSuggestionList';

import { WorkbenchNoteFormatBar } from './WorkbenchNoteFormatBar';

import type { NotePart } from '@odysseus/shared-schemas';

interface WorkbenchNoteEditorProps {
  body: readonly NotePart[];
  emptyState: ReactNode;
  onChange: (body: NotePart[]) => void;
}

interface Suggestions {
  quote: TypedQuote;
  anchor: HTMLElement;
  options: BlankOption[];
  activeIndex: number;
}

const NOTE_TEXT = [
  'min-h-[11rem] px-3 py-2 text-body-sm leading-relaxed text-foreground outline-none',
  '[&_p]:my-1 [&_strong]:font-semibold',
  '[&_h3]:mb-1 [&_h3]:mt-3 [&_h3:first-child]:mt-1 [&_h3]:font-mono [&_h3]:text-label-xs [&_h3]:font-semibold [&_h3]:uppercase [&_h3]:tracking-meta [&_h3]:text-foreground/80',
  '[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5',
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

const quoteViews = (board: SolvedBoard) => ({
  reference: (node: { attrs: Record<string, string> }) => ({
    dom: chipNode({ name: node.attrs['name'], id: node.attrs['id'] || undefined }, board),
  }),
});

export function WorkbenchNoteEditor({ body, emptyState, onChange }: WorkbenchNoteEditorProps) {
  const board = useWorkbenchStore(state => state.board);
  const mountRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>();
  const initialBody = useRef(body);
  const emittedBody = useRef(JSON.stringify(body));
  const latest = useRef({ board, onChange });
  const suggestionsRef = useRef<Suggestions>();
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
    const options = quote ? referenceOptions(latest.current.board, quote.typed) : [];
    const block = view.domAtPos(view.state.selection.$from.start()).node;
    if (!quote || !options.length || !(block instanceof HTMLElement)) {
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

  const pick = (option: BlankOption) => {
    const view = viewRef.current;
    const current = suggestionsRef.current;
    if (!view || !current || !option.name) return;
    const entry = findReferenced(latest.current.board, { name: option.name });
    const reference = entry ? { name: entry.name, id: entry.id } : { name: option.name };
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

  const steerRef = useRef({ refreshSuggestions, steerSuggestions });
  useEffect(() => {
    steerRef.current = { refreshSuggestions, steerSuggestions };
  });

  useLayoutEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const view = new EditorView(mount, {
      state: EditorState.create({ doc: noteDocOf(initialBody.current), plugins: PLUGINS }),
      nodeViews: quoteViews(latest.current.board),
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
        steerRef.current.refreshSuggestions(view);
      },
      handleKeyDown: (_view, event) => steerRef.current.steerSuggestions(event),
      handleDOMEvents: {
        blur: () => {
          steerRef.current.refreshSuggestions(view);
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
    const doc = noteDocOf(body);
    const at = Math.min(view.state.selection.from, doc.content.size);
    const next = EditorState.create({
      doc,
      plugins: PLUGINS,
      selection: TextSelection.near(doc.resolve(at)),
    });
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
          {editorState && <WorkbenchNoteFormatBar state={editorState} onFormat={format} />}
        </div>
      </div>
      <div className="relative">
        <div ref={mountRef} />
        {!hasText && <div className="pointer-events-none absolute inset-0">{emptyState}</div>}
      </div>
      {suggestions && (
        <WorkbenchStepSuggestionList
          anchor={suggestions.anchor}
          options={suggestions.options}
          activeIndex={suggestions.activeIndex}
          onPick={pick}
        />
      )}
    </div>
  );
}

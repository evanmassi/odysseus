import { useEffect, useRef, useState } from 'react';

import { Check, Plus } from 'lucide-react';

import { Button, buttonFace, Input, Select, type SelectOption } from '@shared/ui';

import { focusOnMount } from '../../../utils/dom/focusOnMount';

import { ADD_ICON } from './addIconClass';
import { ALREADY_LISTED } from './alreadyListedClass';

interface WorkbenchMaterialPickProps {
  label: string;
  placeholder?: string;
  newLabel: string;
  example: string;
  options: SelectOption[];
  onPick: (materialId: string) => void;
  onCreate: (text: string) => void;
  typedNote?: (text: string) => string | undefined;
  clear?: { label: string; onClear: () => void };
  value?: string;
  isQuiet?: boolean;
  isButton?: boolean;
  shouldTypeWhenEmpty?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
}

const NEW_MATERIAL = '__new-material__';
const CLEAR = '__clear__';
const SAVED_SHOWN_MS = 2000;
const SAVED_FADE_MS = 500;

type SavedPhase = 'shown' | 'fading';

export function WorkbenchMaterialPick({
  label,
  placeholder,
  newLabel,
  example,
  options,
  onPick,
  onCreate,
  typedNote,
  clear,
  value,
  isQuiet = true,
  isButton = false,
  shouldTypeWhenEmpty = true,
  size = 'xs',
  className,
}: WorkbenchMaterialPickProps) {
  const [isTyping, setIsTyping] = useState(false);
  const [text, setText] = useState('');
  const [savedPhase, setSavedPhase] = useState<SavedPhase>();
  const typedRef = useRef('');
  const onCreateRef = useRef(onCreate);
  const typedNoteRef = useRef(typedNote);
  useEffect(() => {
    onCreateRef.current = onCreate;
    typedNoteRef.current = typedNote;
  });
  useEffect(
    () => () => {
      const typed = typedRef.current;
      if (typed.trim() && !typedNoteRef.current?.(typed)) onCreateRef.current(typed);
    },
    []
  );
  useEffect(() => {
    if (!savedPhase) return;
    const isShown = savedPhase === 'shown';
    const timer = setTimeout(
      () => setSavedPhase(isShown ? 'fading' : undefined),
      isShown ? SAVED_SHOWN_MS : SAVED_FADE_MS
    );
    return () => clearTimeout(timer);
  }, [savedPhase]);
  const type = (next: string) => {
    typedRef.current = next;
    setText(next);
  };

  const addIcon = <Plus aria-hidden className={ADD_ICON} />;
  if (isButton && !isTyping && !options.length) {
    return (
      <Button variant="ghost" size="xs" leftIcon={addIcon} onClick={() => setIsTyping(true)}>
        {label}
      </Button>
    );
  }

  if (isTyping || (shouldTypeWhenEmpty && !options.length)) {
    const note = text.trim() ? typedNote?.(text) : undefined;
    const finish = () => {
      type('');
      setIsTyping(false);
    };
    const create = () => {
      const typed = typedRef.current;
      if (typed.trim() && !note) {
        onCreate(typed);
        setSavedPhase('shown');
      }
      finish();
    };
    return (
      <span className="inline-flex items-center gap-2">
        <span className="inline-flex w-48">
          <Input
            size="sm"
            fullWidth
            value={text}
            ref={isTyping ? focusOnMount : undefined}
            placeholder={`e.g. ${example}`}
            aria-label={`${label}, new to Materials`}
            spellCheck={false}
            autoComplete="off"
            inputClassName="placeholder:italic"
            onValueChange={type}
            onKeyDown={event => {
              if (event.key === 'Escape') finish();
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (!note) create();
            }}
            onBlur={create}
          />
        </span>
        {note && (
          <span role="status" className={ALREADY_LISTED}>
            {note}
          </span>
        )}
      </span>
    );
  }

  const face = buttonFace('ghost', 'xs');
  return (
    <Select
      face={
        isButton ? (
          <span className={face.className}>
            <span className={face.iconClassName}>{addIcon}</span>
            {label}
          </span>
        ) : undefined
      }
      size={size}
      isQuiet={isQuiet}
      isSearchable
      state={savedPhase === 'shown' && value !== undefined ? 'success' : 'default'}
      renderValue={
        savedPhase
          ? ([selected]) => (
              <span className="flex items-center gap-2 text-foreground">
                {selected?.icon}
                {selected?.label}
                <Check
                  role="img"
                  aria-label="Saved"
                  className={`h-3.5 w-3.5 flex-none text-success-text transition-opacity duration-500 motion-reduce:transition-none ${
                    savedPhase === 'fading' ? 'opacity-0' : ''
                  }`}
                />
              </span>
            )
          : undefined
      }
      value={value ?? null}
      placeholder={placeholder ?? label}
      className={className}
      options={[
        ...options,
        { value: NEW_MATERIAL, label: newLabel, isAlwaysShown: true },
        ...(clear ? [{ value: CLEAR, label: clear.label, isAlwaysShown: true }] : []),
      ]}
      aria-label={label}
      onChange={(choice, searchText) => {
        if (choice === NEW_MATERIAL) {
          type(searchText);
          setIsTyping(true);
        } else if (choice === CLEAR) clear?.onClear();
        else onPick(String(choice));
      }}
    />
  );
}

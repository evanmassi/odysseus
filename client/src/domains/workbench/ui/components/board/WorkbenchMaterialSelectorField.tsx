import { useEffect, useMemo, useRef, useState } from 'react';

import { Input } from '@shared/ui';

import { useMaterialKnowledge } from '../../../hooks/useMaterialKnowledge';
import { whileProtocolStaysOpen } from '../../../stores/workbenchStore';
import { focusOnMount } from '../../../utils/dom/focusOnMount';

import { ALREADY_LISTED } from './alreadyListedClass';

import type { MaterialKnowledge } from '../../../utils/materials/materialGuesser';

interface WorkbenchMaterialSelectorFieldProps {
  label: string;
  example: string;
  startText: string;
  isFocused: boolean;
  isInstanceSelector: boolean;
  typedNote?: (text: string) => string | undefined;
  onCreate: (text: string, known: MaterialKnowledge) => void;
  onDone: () => void;
}

export function WorkbenchMaterialSelectorField({
  label,
  example,
  startText,
  isFocused,
  isInstanceSelector,
  typedNote,
  onCreate,
  onDone,
}: WorkbenchMaterialSelectorFieldProps) {
  const [text, setText] = useState(startText);
  const typedNames = useMemo(
    () => (isInstanceSelector || !text.trim() ? [] : [text]),
    [isInstanceSelector, text]
  );
  const known = useMaterialKnowledge(typedNames);
  const typedRef = useRef(startText);
  const onCreateRef = useRef(onCreate);
  const typedNoteRef = useRef(typedNote);
  const knownRef = useRef(known);
  useEffect(() => {
    onCreateRef.current = onCreate;
    typedNoteRef.current = typedNote;
    knownRef.current = known;
  });
  useEffect(
    () =>
      whileProtocolStaysOpen(() => {
        const typed = typedRef.current;
        if (typed.trim() && !typedNoteRef.current?.(typed)) {
          onCreateRef.current(typed, knownRef.current);
        }
      }),
    []
  );
  const type = (next: string) => {
    typedRef.current = next;
    setText(next);
  };

  const note = text.trim() ? typedNote?.(text) : undefined;
  const finish = () => {
    type('');
    onDone();
  };
  const create = () => {
    const typed = typedRef.current;
    if (typed.trim() && !note) onCreate(typed, known);
    finish();
  };
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex w-48">
        <Input
          size="sm"
          fullWidth
          value={text}
          ref={isFocused ? focusOnMount : undefined}
          placeholder={`e.g. ${example}`}
          aria-label={`${label}, new to Materials`}
          spellCheck={false}
          autoComplete="off"
          inputClassName="placeholder:italic"
          onValueChange={type}
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== 'Escape') return;
            event.preventDefault();
            if (event.key === 'Escape') finish();
            else if (!note) create();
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

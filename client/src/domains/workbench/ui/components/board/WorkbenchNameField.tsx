import { useRef, useState, type ReactNode } from 'react';

import { normalizeMaterialKey, withGreekLetters } from '@odysseus/shared-schemas';

import { useFocusReturn } from '../../../hooks/useFocusReturn';
import { focusOnMount } from '../../../utils/dom/focusOnMount';
import { WorkbenchPlateSuggestionList } from '../cards/plateMap/WorkbenchPlateSuggestionList';

interface WorkbenchNameFieldProps {
  name: string;
  shown: ReactNode;
  label: string;
  placeholder?: string;
  className: string;
  fieldClassName?: string;
  offers?: readonly string[];
  offersLabel?: string;
  onRename: (name: string) => void;
}

const MIN_FIELD_CH = 14;
const FIELD_ROOM_CH = 4;
const OFFER_LIMIT = 6;

export function WorkbenchNameField({
  name,
  shown,
  label,
  placeholder,
  className,
  fieldClassName = 'max-w-none text-body-sm',
  offers = [],
  offersLabel,
  onRename,
}: WorkbenchNameFieldProps) {
  const [typed, setTyped] = useState<string>();
  const isFinishedRef = useRef(false);
  const { returnFocus, returnRef } = useFocusReturn();

  const finish = (text: string) => {
    if (isFinishedRef.current) return;
    isFinishedRef.current = true;
    setTyped(undefined);
    const next = withGreekLetters(text.trim());
    if (next !== name) onRename(next);
  };

  const cancel = () => {
    isFinishedRef.current = true;
    setTyped(undefined);
  };

  if (typed === undefined) {
    return (
      <button
        ref={returnRef}
        type="button"
        data-focus-name
        className={`inline-edit text-left ${className}`}
        onClick={() => {
          isFinishedRef.current = false;
          setTyped(name);
        }}
      >
        {shown}
      </button>
    );
  }

  const typedKey = typed === name ? '' : normalizeMaterialKey(typed);
  const matching = offers
    .filter(offer => normalizeMaterialKey(offer).includes(typedKey))
    .slice(0, OFFER_LIMIT);
  return (
    <span
      role="presentation"
      className={offers.length ? 'inline-flex flex-col items-start gap-1' : 'contents'}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) finish(typed);
      }}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        returnFocus();
        cancel();
      }}
    >
      <input
        ref={focusOnMount}
        value={typed}
        aria-label={label}
        placeholder={placeholder}
        spellCheck={false}
        className={`inline-edit-field text-foreground ${fieldClassName}`}
        style={{ width: `${Math.max(MIN_FIELD_CH, name.length + FIELD_ROOM_CH)}ch` }}
        onChange={event => setTyped(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key !== 'Enter') return;
          // PITFALL: Firefox sends the rest of this Enter to the name that takes focus, which would open the box again.
          event.preventDefault();
          returnFocus();
          finish(typed);
        }}
      />
      <WorkbenchPlateSuggestionList
        label={offersLabel}
        suggestions={matching.map(offer => ({ key: offer, text: offer }))}
        onPick={offer => {
          returnFocus();
          finish(offer);
        }}
      />
    </span>
  );
}

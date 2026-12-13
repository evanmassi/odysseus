import { useEffect, useState } from 'react';

import { Check, Plus } from 'lucide-react';

import { Button, buttonFace, Select, type SelectOption } from '@shared/ui';

import { ADD_ICON } from './addIconClass';
import { WorkbenchMaterialSelectorField } from './WorkbenchMaterialSelectorField';

import type { MaterialKnowledge } from '../../../utils/materials/materialGuesser';

interface WorkbenchMaterialSelectorProps {
  label: string;
  placeholder?: string;
  newLabel: string;
  example: string;
  options: SelectOption[];
  onPick: (materialId: string) => void;
  onCreate: (text: string, known: MaterialKnowledge) => void;
  typedNote?: (text: string) => string | undefined;
  onTypingLeft?: () => void;
  clear?: { label: string; onClear: () => void };
  value?: string;
  isQuiet?: boolean;
  isButton?: boolean;
  shouldTypeWhenEmpty?: boolean;
  isInstanceSelector?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
}

const NEW_MATERIAL = '__new-material__';
const CLEAR = '__clear__';
const SAVED_SHOWN_MS = 2000;
const SAVED_FADE_MS = 500;

type SavedPhase = 'shown' | 'fading';

export function WorkbenchMaterialSelector({
  label,
  placeholder,
  newLabel,
  example,
  options,
  onPick,
  onCreate,
  typedNote,
  onTypingLeft,
  clear,
  value,
  isQuiet = true,
  isButton = false,
  shouldTypeWhenEmpty = true,
  isInstanceSelector = false,
  size = 'xs',
  className,
}: WorkbenchMaterialSelectorProps) {
  const [isTyping, setIsTyping] = useState(false);
  const [startText, setStartText] = useState('');
  const [savedPhase, setSavedPhase] = useState<SavedPhase>();
  useEffect(() => {
    if (!savedPhase) return;
    const isShown = savedPhase === 'shown';
    const timer = setTimeout(
      () => setSavedPhase(isShown ? 'fading' : undefined),
      isShown ? SAVED_SHOWN_MS : SAVED_FADE_MS
    );
    return () => clearTimeout(timer);
  }, [savedPhase]);
  const startTyping = (typed: string) => {
    setStartText(typed);
    setIsTyping(true);
  };

  const addIcon = <Plus aria-hidden className={ADD_ICON} />;
  if (isButton && !isTyping && !options.length) {
    return (
      <Button variant="ghost" size="xs" leftIcon={addIcon} onClick={() => startTyping('')}>
        {label}
      </Button>
    );
  }

  if (isTyping || (shouldTypeWhenEmpty && !options.length)) {
    return (
      <WorkbenchMaterialSelectorField
        label={label}
        example={example}
        startText={startText}
        isFocused={isTyping}
        isInstanceSelector={isInstanceSelector}
        typedNote={typedNote}
        onCreate={(typed, known) => {
          onCreate(typed, known);
          setSavedPhase('shown');
        }}
        onDone={() => {
          setIsTyping(false);
          onTypingLeft?.();
        }}
      />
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
        if (choice === NEW_MATERIAL) startTyping(searchText);
        else if (choice === CLEAR) clear?.onClear();
        else onPick(String(choice));
      }}
    />
  );
}

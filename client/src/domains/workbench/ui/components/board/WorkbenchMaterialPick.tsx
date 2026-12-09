import { useEffect, useRef, useState } from 'react';

import { Plus } from 'lucide-react';

import { Button, buttonFace, Input, Select, type SelectOption } from '@shared/ui';

import { focusOnMount } from '../../../utils/dom/focusOnMount';

import { ADD_ICON } from './addIconClass';

interface WorkbenchMaterialPickProps {
  label: string;
  placeholder?: string;
  newLabel: string;
  example: string;
  options: SelectOption[];
  onPick: (materialId: string) => void;
  onCreate: (text: string) => void;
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

export function WorkbenchMaterialPick({
  label,
  placeholder,
  newLabel,
  example,
  options,
  onPick,
  onCreate,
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
  const typedRef = useRef('');
  const onCreateRef = useRef(onCreate);
  useEffect(() => {
    onCreateRef.current = onCreate;
  });
  useEffect(
    () => () => {
      if (typedRef.current.trim()) onCreateRef.current(typedRef.current);
    },
    []
  );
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
    const finish = () => {
      type('');
      setIsTyping(false);
    };
    const create = () => {
      const typed = typedRef.current;
      if (typed.trim()) onCreate(typed);
      finish();
    };
    return (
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
            create();
          }}
          onBlur={create}
        />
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

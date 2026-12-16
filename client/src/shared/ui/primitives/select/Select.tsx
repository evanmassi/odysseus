import React, {
  Fragment,
  forwardRef,
  useState,
  useRef,
  useCallback,
  useMemo,
  useId,
  useEffect,
  useLayoutEffect,
} from 'react';

import { withLatinLetters } from '@odysseus/shared-schemas';
import { cva } from 'class-variance-authority';
import { createPortal } from 'react-dom';

import { useMergedRef } from '@shared/hooks';

import { MENU_GROUP_HEADING } from '../menus/menuGroupHeadingClass';
import { ScrollArea } from '../scroll-area/ScrollArea';
import {
  ROW_HOVER_GLOW,
  ROW_LIT_HOVER,
  ROW_LIT_SELECTED_HOVER,
  ROW_SELECTED,
  ROW_TONE,
} from '../table/rowGlow';

import { defaultSelectProps } from './types';

import type { SelectOption, SelectProps, SelectRef } from './types';

const TRIGGER_FOCUS_SHADOW = 'shadow-[var(--input-focus-shadow)]';
const POPUP_SHADOW = 'shadow-[var(--popup-shadow)]';

const DROPDOWN_MAX_HEIGHT = 240;

const typedKey = (text: string) => withLatinLetters(text.toLowerCase());

const nextMatchIndex = (options: readonly SelectOption[], prefix: string, from: number) => {
  for (let step = 0; step < options.length; step++) {
    const index = (from + step) % options.length;
    if (typedKey(options[index].label).startsWith(prefix)) return index;
  }
  return -1;
};

const ICON_BUTTON =
  'p-0.5 text-secondary-foreground transition-colors hover:text-foreground dark:hover:[text-shadow:0_0_8px_color-mix(in_srgb,currentColor_70%,transparent)] focus:outline-none focus-visible:text-foreground dark:focus-visible:[text-shadow:0_0_8px_color-mix(in_srgb,currentColor_70%,transparent)]';

const FIELD_TEXT = {
  inline: 'px-2 font-mono text-data-sm',
  xs: 'px-2 text-body-sm',
  sm: 'px-3 text-body',
  md: 'px-3 text-body',
} as const;
const LIST_TEXT = 'px-3 text-body';

const selectVariants = cva(
  [
    'relative w-full cursor-pointer',
    'bg-[hsl(var(--input-well))] border',
    'transition-[border-color,background,box-shadow] duration-200',
    'disabled:opacity-50 disabled:cursor-not-allowed',
    'focus-visible:outline-none focus-visible:border-primary/70 focus-visible:bg-primary/[0.04]',
    'focus-visible:shadow-[var(--input-focus-shadow)]',
  ],
  {
    variants: {
      size: {
        inline: `h-5 ${FIELD_TEXT.inline}`,
        xs: `h-7 ${FIELD_TEXT.xs}`,
        sm: `h-8 ${FIELD_TEXT.sm}`,
        md: `h-9 ${FIELD_TEXT.md}`,
      },
      isOpen: {
        true: `border-primary/70 bg-primary/[0.04] ${TRIGGER_FOCUS_SHADOW}`,
        false: '',
      },
      state: {
        default: 'border-line-faint',
        error: 'border-danger-border',
        warning: 'border-warning-border',
        success: 'border-success-border',
      },
      disabled: {
        true: '',
        false: '',
      },
    },
    compoundVariants: [
      { isOpen: true, state: 'default', class: 'border-primary/70' },
      {
        isOpen: false,
        state: 'default',
        disabled: false,
        class: 'hover:border-foreground/30',
      },
    ],
    defaultVariants: {
      size: 'md',
      isOpen: false,
      state: 'default',
      disabled: false,
    },
  }
);

const dropdownVariants = cva(
  [
    'fixed z-popover',
    'bg-card border border-line-mid',
    'overflow-hidden flex flex-col',
    'py-1',
    POPUP_SHADOW,
  ],
  {
    variants: {
      isOpen: {
        true: 'opacity-100',
        false: 'opacity-0 pointer-events-none',
      },
    },
    defaultVariants: {
      isOpen: false,
    },
  }
);

const GHOST = 'invisible col-start-1 row-start-1 h-0 overflow-hidden whitespace-nowrap';

const optionVariants = cva(
  [
    'flex items-center gap-2 py-2 cursor-pointer',
    'transition-[background-image,box-shadow,color] duration-150',
    ROW_TONE.primary,
  ],
  {
    variants: {
      isSelected: {
        true: `${ROW_SELECTED} font-semibold text-foreground dark:text-white`,
        false: `${ROW_HOVER_GLOW.primary} text-foreground/75 hover:text-foreground`,
      },
      isHighlighted: {
        true: '',
        false: '',
      },
      isDisabled: {
        true: 'opacity-50 cursor-not-allowed',
        false: '',
      },
    },
    compoundVariants: [
      { isSelected: false, isHighlighted: true, className: `${ROW_LIT_HOVER} text-foreground` },
      { isSelected: true, isHighlighted: true, className: ROW_LIT_SELECTED_HOVER },
    ],
    defaultVariants: {
      isSelected: false,
      isHighlighted: false,
      isDisabled: false,
    },
  }
);

export const Select = forwardRef<SelectRef, SelectProps>(
  (
    {
      options,
      value,
      clearable = defaultSelectProps.clearable,
      disabled = defaultSelectProps.disabled,
      size = defaultSelectProps.size,
      state = defaultSelectProps.state,
      placeholder = defaultSelectProps.placeholder,
      fullWidth = defaultSelectProps.fullWidth,
      isQuiet = defaultSelectProps.isQuiet,
      fitsWidestOption = defaultSelectProps.fitsWidestOption,
      isSearchable = defaultSelectProps.isSearchable,
      label,
      labelClassName,
      error,
      onChange,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      className,
      renderOption,
      renderValue,
      face,
    },
    ref
  ) => {
    const currentState = error ? 'error' : state;

    const [isOpen, setIsOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const [query, setQuery] = useState('');
    const searchRef = useRef<HTMLInputElement>(null);

    const selectRef = useRef<HTMLDivElement>(null);
    const mergedSelectRef = useMergedRef(ref, selectRef);
    const optionsRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const typeaheadRef = useRef('');
    const typeaheadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [dropdownPosition, setDropdownPosition] = useState({
      top: 0,
      left: 0,
      width: 0,
      openUpward: false,
    });

    const id = useId();
    const labelId = `${id}-label`;
    const listboxId = `${id}-listbox`;
    const errorId = `${id}-error`;

    const isTiered = useMemo(() => options.some(option => option.depth), [options]);

    const shownOptions = useMemo(() => {
      const wanted = typedKey(query.trim());
      if (!isSearchable || !wanted) return options;
      return options.filter(
        option =>
          !!option.isAlwaysShown ||
          typedKey(option.label).includes(wanted) ||
          (!!option.description && typedKey(option.description).includes(wanted)) ||
          (!!option.group && typedKey(option.group).includes(wanted))
      );
    }, [isSearchable, options, query]);

    useEffect(() => {
      if (!isOpen) {
        setQuery('');
        return;
      }
      if (isSearchable) searchRef.current?.focus();
    }, [isOpen, isSearchable]);

    const selectedOptions = useMemo(() => {
      // PITFALL: '' is a valid value, so only null and undefined mean nothing is selected.
      if (value === null || value === undefined) return [];
      return options.filter(option => option.value === value);
    }, [value, options]);

    const handleOptionSelect = useCallback(
      (option: SelectOption) => {
        if (option.disabled) return;
        onChange?.(option.value, query);
        setIsOpen(false);
      },
      [onChange, query]
    );

    const handleClear = useCallback(
      (e: React.MouseEvent) => {
        e.stopPropagation();
        onChange?.(null, '');
      },
      [onChange]
    );

    const handleToggle = useCallback(() => {
      if (disabled) return;

      const newIsOpen = !isOpen;
      setIsOpen(newIsOpen);
      if (!newIsOpen) setHighlightedIndex(-1);
    }, [disabled, isOpen]);

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent) => {
        switch (e.key) {
          case 'ArrowDown':
            e.preventDefault();
            if (!isOpen) {
              setIsOpen(true);
            } else {
              setHighlightedIndex(prev => (prev < shownOptions.length - 1 ? prev + 1 : prev));
            }
            break;

          case 'ArrowUp':
            e.preventDefault();
            if (isOpen) {
              setHighlightedIndex(prev => (prev > 0 ? prev - 1 : prev));
            }
            break;

          case 'Enter':
          case ' ':
            if (isSearchable && isOpen && e.key === ' ') break;
            e.preventDefault();
            if (!isOpen) {
              setIsOpen(true);
            } else {
              const highlighted = shownOptions[highlightedIndex];
              if (highlighted) handleOptionSelect(highlighted);
            }
            break;

          case 'Tab': {
            if (!isOpen) break;
            const highlighted = shownOptions[highlightedIndex];
            if (isSearchable) selectRef.current?.focus();
            if (highlighted) handleOptionSelect(highlighted);
            else setIsOpen(false);
            break;
          }

          case 'Escape':
            if (isOpen) {
              e.preventDefault();
              setIsOpen(false);
              selectRef.current?.focus();
            }
            break;

          default: {
            if (e.key.length > 1) break;
            if (isSearchable) {
              if (!isOpen) {
                setIsOpen(true);
                setQuery(e.key);
                e.preventDefault();
              }
              setHighlightedIndex(0);
              break;
            }

            e.preventDefault();
            typeaheadRef.current += e.key;

            if (typeaheadTimerRef.current) clearTimeout(typeaheadTimerRef.current);
            typeaheadTimerRef.current = setTimeout(() => {
              typeaheadRef.current = '';
            }, 500);

            const typed = typedKey(typeaheadRef.current);
            const isOneLetterRepeated = [...typed].every(letter => letter === typed[0]);
            const currentIndex = isOpen
              ? highlightedIndex
              : options.findIndex(option => option.value === value);
            const matchIndex = isOneLetterRepeated
              ? nextMatchIndex(options, typed[0], currentIndex + 1)
              : nextMatchIndex(options, typed, Math.max(currentIndex, 0));

            if (matchIndex >= 0) {
              if (isOpen) {
                setHighlightedIndex(matchIndex);
              } else {
                handleOptionSelect(options[matchIndex]);
              }
            }
            break;
          }
        }
      },
      [isOpen, isSearchable, highlightedIndex, options, shownOptions, value, handleOptionSelect]
    );

    useEffect(() => {
      return () => {
        if (typeaheadTimerRef.current) clearTimeout(typeaheadTimerRef.current);
      };
    }, []);

    const updateDropdownPosition = useCallback(() => {
      if (!selectRef.current) return;
      const rect = selectRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < DROPDOWN_MAX_HEIGHT + 8 && rect.top > spaceBelow;
      setDropdownPosition({
        top: openUpward ? rect.top - 4 : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        openUpward,
      });
    }, []);

    useLayoutEffect(() => {
      if (!isOpen) return;

      updateDropdownPosition();

      window.addEventListener('scroll', updateDropdownPosition, true);
      window.addEventListener('resize', updateDropdownPosition);

      return () => {
        window.removeEventListener('scroll', updateDropdownPosition, true);
        window.removeEventListener('resize', updateDropdownPosition);
      };
    }, [isOpen, updateDropdownPosition]);

    // PITFALL: the dropdown is portaled, so an outside click must miss both the trigger and the dropdown.
    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        const target = event.target as Node;
        const clickedTrigger = selectRef.current?.contains(target);
        const clickedDropdown = dropdownRef.current?.contains(target);

        if (!clickedTrigger && !clickedDropdown) {
          setIsOpen(false);
        }
      };

      if (isOpen) {
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
      }

      return undefined;
    }, [isOpen]);

    useEffect(() => {
      if (!isOpen) return;
      const dropdown = dropdownRef.current;
      const shown =
        highlightedIndex >= 0
          ? dropdown?.querySelectorAll<HTMLElement>('[role="option"]')[highlightedIndex]
          : dropdown?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
      shown?.scrollIntoView({ block: 'nearest' });
    }, [isOpen, highlightedIndex]);

    const wrapperClasses = fullWidth ? 'relative w-full' : 'relative';
    const selectClasses = selectVariants({
      size,
      isOpen,
      state: currentState,
      disabled,
      className: `${isQuiet ? 'select-quiet' : ''} ${className ?? ''}`,
    });

    const dropdownClasses = dropdownVariants({ isOpen });

    const renderDisplayValueContent = () => {
      if (selectedOptions.length === 0) {
        return <span className="text-foreground/40">{placeholder}</span>;
      }

      const firstOption = selectedOptions[0];
      if (firstOption.value === '') {
        return <span className="text-foreground/40">{firstOption.label}</span>;
      }

      if (renderValue) {
        return renderValue(selectedOptions);
      }

      return (
        <span className="text-foreground flex items-center gap-2">
          {firstOption.icon && <span>{firstOption.icon}</span>}
          {firstOption.label}
        </span>
      );
    };

    return (
      <div className={wrapperClasses}>
        {label && (
          <label
            id={labelId}
            className={
              labelClassName ??
              `block font-medium text-secondary-foreground ${
                size === 'xs' ? 'text-body-sm mb-0.5' : 'text-body-sm mb-1.5'
              }`
            }
          >
            {label}
          </label>
        )}

        <div
          ref={mergedSelectRef}
          className={face ? 'inline-flex' : selectClasses}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy ?? (label ? labelId : undefined)}
          aria-describedby={error ? errorId : undefined}
          tabIndex={disabled ? -1 : 0}
        >
          {face ?? (
            <div className="flex items-center justify-between h-full">
              <div
                className={`flex-1 truncate ${isQuiet ? 'text-right' : ''} ${fitsWidestOption ? 'grid' : ''}`}
              >
                {fitsWidestOption ? (
                  <>
                    <span className="col-start-1 row-start-1 truncate">
                      {renderDisplayValueContent()}
                    </span>
                    <span aria-hidden className={GHOST}>
                      {placeholder}
                    </span>
                    {options.map(option => (
                      <span
                        key={option.value}
                        aria-hidden
                        className={`${GHOST} flex gap-2 font-semibold`}
                      >
                        {option.icon && <span>{option.icon}</span>}
                        {option.label}
                        <span />
                      </span>
                    ))}
                  </>
                ) : (
                  renderDisplayValueContent()
                )}
              </div>

              <div className={isQuiet ? 'select-quiet__chrome' : 'contents'}>
                <div className="flex items-center gap-1">
                  {clearable && selectedOptions.length > 0 && !disabled && (
                    <button
                      type="button"
                      onClick={handleClear}
                      className={ICON_BUTTON}
                      aria-label="Clear selection"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12z" />
                      </svg>
                    </button>
                  )}

                  <svg
                    className={`w-4 h-4 text-secondary-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z" />
                  </svg>
                </div>
              </div>
            </div>
          )}
        </div>

        {createPortal(
          <div
            ref={dropdownRef}
            className={dropdownClasses}
            data-select-dropdown
            role="presentation"
            onMouseDown={e => {
              e.stopPropagation();
              if (e.target !== searchRef.current) e.preventDefault();
            }}
            style={{
              ...(dropdownPosition.openUpward
                ? { bottom: window.innerHeight - dropdownPosition.top, left: dropdownPosition.left }
                : { top: dropdownPosition.top, left: dropdownPosition.left }),
              minWidth: dropdownPosition.width,
              ...(fitsWidestOption && { width: dropdownPosition.width }),
              maxHeight: DROPDOWN_MAX_HEIGHT,
            }}
          >
            {isSearchable && (
              <input
                ref={searchRef}
                value={query}
                placeholder="Type to search"
                aria-label={`Search ${ariaLabel ?? label ?? 'options'}`}
                spellCheck={false}
                autoComplete="off"
                className="mx-2 mb-1 border-b border-line-faint bg-transparent px-1 py-1 text-body-sm text-foreground outline-none placeholder:text-foreground/40"
                onChange={event => {
                  setQuery(event.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleKeyDown}
              />
            )}
            <ScrollArea className="flex-1 min-h-0">
              <div
                ref={optionsRef}
                role="listbox"
                id={listboxId}
                // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- Empty label should fallback to 'Select'
                aria-label={`${label || 'Select'} options`}
              >
                {shownOptions.length === 0 ? (
                  <div className="px-3 py-2 text-body-sm text-foreground/40">No options found</div>
                ) : (
                  shownOptions.map((option, index) => {
                    const isSelected = selectedOptions.some(
                      selected => selected.value === option.value
                    );
                    const isHighlighted = index === highlightedIndex;
                    // PITFALL: headings render as siblings so option indices stay aligned with keyboard navigation.
                    const startsGroup =
                      !!option.group && option.group !== shownOptions[index - 1]?.group;

                    return (
                      <Fragment key={option.value}>
                        {startsGroup && (
                          <div role="presentation" className={MENU_GROUP_HEADING}>
                            {option.group}
                          </div>
                        )}
                        <div
                          className={optionVariants({
                            className: fitsWidestOption ? FIELD_TEXT[size] : LIST_TEXT,
                            isSelected,
                            isHighlighted,
                            isDisabled: option.disabled,
                          })}
                          onClick={() => handleOptionSelect(option)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOptionSelect(option);
                            }
                          }}
                          role="option"
                          aria-selected={isSelected}
                          aria-disabled={option.disabled}
                          tabIndex={isOpen && isHighlighted ? 0 : -1}
                        >
                          {renderOption ? (
                            renderOption(option, { isSelected, isHighlighted })
                          ) : (
                            <>
                              {option.icon && <span className="flex-shrink-0">{option.icon}</span>}

                              <div
                                className="flex-1 min-w-0"
                                style={
                                  option.depth
                                    ? { paddingLeft: `${option.depth * 0.875}rem` }
                                    : undefined
                                }
                              >
                                <div
                                  className={`truncate ${isTiered && !option.depth ? 'font-semibold' : ''}`}
                                >
                                  {option.label}
                                </div>
                                {option.description && (
                                  <div className="text-caption text-muted-foreground truncate">
                                    {option.description}
                                  </div>
                                )}
                              </div>

                              {isSelected && (
                                <svg
                                  className="w-4 h-4 text-primary"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19L21 7l-1.41-1.41z" />
                                </svg>
                              )}
                            </>
                          )}
                        </div>
                      </Fragment>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          </div>,
          document.body
        )}

        {error && (
          <p id={errorId} className="text-caption mt-1 text-danger-text" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Select.displayName = 'Select';

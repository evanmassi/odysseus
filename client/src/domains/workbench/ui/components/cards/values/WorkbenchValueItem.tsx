import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';

import { withGreekLetters, type SavedTerm } from '@odysseus/shared-schemas';

import { Button, DropdownMenu, MenuItem, Tooltip } from '@shared/ui';
import { ROW_HOVER_GLOW } from '@shared/ui/primitives/table/rowGlow';

import { useFocusLeave } from '../../../../hooks/useFocusLeave';
import { focusQuietly } from '../../../../utils/dom/focusItem';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { isFinishingEdit } from '../../../../utils/dom/isFinishingEdit';
import { isTabbingOut } from '../../../../utils/dom/tabStops';
import { usageTitle } from '../../../../utils/formulas/nameUsage';
import { displayValue, isUnreadableAmount } from '../../../../utils/formulas/quantities';
import { type KindChoice } from '../../../../utils/terms/savedTerms';
import { withPerLabwareKind } from '../../../../utils/terms/termLookup';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';
import { ROW_ACTION } from '../materials/materialTableStyles';
import { wellTooltipContent } from '../plateMap/wellTooltipContent';

import { NEEDED_TEXT } from './valueTableStyles';

export type ValueItemField = 'name' | 'value';

export interface ValueLanding {
  itemId: string;
  place: ValueItemField | 'kind';
}

export interface ValueRowData {
  id: string;
  label: string;
  fullName: string;
  value: string;
  unit: string;
  isNameTaken: boolean;
  usage: string;
  neededNote: string;
  term: SavedTerm | undefined;
  kindTag: string;
  kindNote: string;
  kindChoices: readonly KindChoice[];
}

export interface GeneralValueActions {
  onEdit: (itemId: string, cell: ValueItemField | undefined) => void;
  onMoveEdit: (itemId: string, cell: ValueItemField, step: 1 | -1) => boolean;
  onRename: (itemId: string, name: string) => void;
  onValueChange: (itemId: string, value: string) => void;
  onUnitChange: (itemId: string, unit: string) => void;
  onRemove: (itemId: string) => void;
  onMove: (itemId: string, targetKey: string) => void;
  onKind: (itemId: string, term: SavedTerm | undefined) => void;
}

export interface ValueMoveTarget {
  key: string;
  label: string;
}

interface WorkbenchValueItemProps {
  row: ValueRowData;
  editingCell: ValueItemField | undefined;
  actions: GeneralValueActions;
  landingRef: MutableRefObject<ValueLanding | undefined>;
  moveTargets?: readonly ValueMoveTarget[];
}

const CELL = 'px-2 py-1.5 align-middle';
const KIND_TAG = 'ml-2 border border-border px-1 text-label-xs text-muted-foreground';

const isSameKind = (a: SavedTerm | undefined, b: SavedTerm) =>
  a?.key === b.key && a.noun === b.noun && !a.of;

function kindChoiceNote(choice: KindChoice, term: SavedTerm | undefined): string | undefined {
  if (isSameKind(term, choice.term)) return 'this one';
  return choice.heldBy ? `now on ${choice.heldBy}` : undefined;
}

export const WorkbenchValueItem = memo(function WorkbenchValueItem({
  row,
  editingCell,
  actions,
  landingRef,
  moveTargets = [],
}: WorkbenchValueItemProps) {
  const nameRef = useRef<HTMLButtonElement>(null);
  const valueRef = useRef<HTMLButtonElement>(null);
  const moveRef = useRef<HTMLButtonElement>(null);
  const kindRef = useRef<HTMLButtonElement>(null);
  const [isMoveMenuOpen, setIsMoveMenuOpen] = useState(false);
  const [isKindMenuOpen, setIsKindMenuOpen] = useState(false);

  useEffect(() => {
    const landing = landingRef.current;
    if (landing?.itemId !== row.id) return;
    landingRef.current = undefined;
    const button = { name: nameRef, value: valueRef, kind: kindRef }[landing.place].current;
    if (button) focusQuietly(button);
  });

  const isInvalid = isUnreadableAmount(row.value, row.unit);
  const usage = usageTitle(row.usage);
  const notes = [row.neededNote, row.kindNote].filter(Boolean);
  const title = notes.length ? wellTooltipContent([usage, ...notes]) : usage;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.defaultPrevented || !editingCell) return;
    if (isFinishingEdit(event)) {
      event.preventDefault();
      landingRef.current = { itemId: row.id, place: editingCell };
      actions.onEdit(row.id, undefined);
    } else if (
      isTabbingOut(event) &&
      actions.onMoveEdit(row.id, editingCell, event.shiftKey ? -1 : 1)
    ) {
      event.preventDefault();
    }
  };

  const leave = useFocusLeave(() => actions.onEdit(row.id, undefined));

  // PITFALL: a box opening in the row would show the row's hover text, which takes the first Escape for itself.
  const handleFocus = (event: React.FocusEvent) => {
    leave.onFocus();
    if (editingCell) event.stopPropagation();
  };

  return (
    <Tooltip content={title}>
      <tr
        data-focus-item
        className={`group ${ROW_HOVER_GLOW.primary} even:bg-[hsl(var(--foreground)/var(--alpha-zebra))] ${row.isNameTaken || row.kindNote || isInvalid ? 'text-danger-text' : ''}`}
      >
        <td
          data-cell={editingCell !== 'name' || undefined}
          className={CELL}
          onKeyDown={editingCell === 'name' ? handleKeyDown : undefined}
          onBlur={leave.onBlur}
          onFocus={handleFocus}
        >
          {editingCell === 'name' ? (
            <input
              ref={focusOnMount}
              defaultValue={row.label}
              placeholder="Name"
              aria-label="Value name"
              spellCheck={false}
              className="inline-edit-field text-body-sm text-foreground"
              onChange={event => actions.onRename(row.id, event.target.value)}
              onBlur={event => {
                const converted = withGreekLetters(event.target.value);
                if (converted !== event.target.value) actions.onRename(row.id, converted);
              }}
            />
          ) : (
            <button
              ref={nameRef}
              type="button"
              data-focus-name
              className="inline-edit text-left text-body-sm text-foreground"
              onClick={() => actions.onEdit(row.id, 'name')}
            >
              {row.label || <span className="text-muted-foreground">Unnamed</span>}
              {row.kindTag && <span className={KIND_TAG}>{row.kindTag}</span>}
              {!row.usage && (
                <span className="ml-2 text-label-xs text-muted-foreground/70">unused</span>
              )}
            </button>
          )}
        </td>
        <td
          data-cell={editingCell !== 'value' || undefined}
          className={`${CELL} whitespace-nowrap text-right`}
          onKeyDown={editingCell === 'value' ? handleKeyDown : undefined}
          onBlur={leave.onBlur}
          onFocus={handleFocus}
        >
          {editingCell === 'value' ? (
            <WorkbenchAmountField
              size="inline"
              value={row.value}
              unit={row.unit}
              placeholder="0"
              inputRef={focusOnMount}
              isInvalid={isInvalid}
              onValueChange={value => actions.onValueChange(row.id, value)}
              onUnitChange={unit => actions.onUnitChange(row.id, unit)}
            />
          ) : (
            <button
              ref={valueRef}
              type="button"
              data-align="end"
              className="inline-edit font-mono text-data-sm"
              onClick={() => actions.onEdit(row.id, 'value')}
            >
              {row.value.trim() ? (
                withPerLabwareKind(displayValue(row.value, row.unit), row.fullName)
              ) : row.neededNote ? (
                <span className={NEEDED_TEXT}>needed</span>
              ) : (
                <span className="font-sans text-label-xs text-muted-foreground">to fill in</span>
              )}
            </button>
          )}
        </td>
        <td
          className="w-px whitespace-nowrap px-1 text-right"
          // PITFALL: focus coming back to these buttons from a menu would open the row's hover text and leave it up.
          onFocus={event => event.stopPropagation()}
        >
          {moveTargets.length > 0 && (
            <>
              <Button
                ref={moveRef}
                variant="ghost"
                size="xs"
                className={isMoveMenuOpen ? '' : ROW_ACTION}
                aria-haspopup="menu"
                aria-expanded={isMoveMenuOpen}
                onClick={() => setIsMoveMenuOpen(isOpen => !isOpen)}
              >
                Move to…
              </Button>
              <DropdownMenu
                isOpen={isMoveMenuOpen}
                onClose={() => setIsMoveMenuOpen(false)}
                triggerRef={moveRef}
                portal
                align="start"
                aria-label="Move to"
                className="min-w-48 py-1"
              >
                {moveTargets.map(target => (
                  <MenuItem
                    key={target.key}
                    label={target.label}
                    onClick={() => {
                      setIsMoveMenuOpen(false);
                      actions.onMove(row.id, target.key);
                    }}
                  />
                ))}
              </DropdownMenu>
            </>
          )}
          <Button
            ref={kindRef}
            variant="ghost"
            size="xs"
            className={isKindMenuOpen ? '' : ROW_ACTION}
            aria-haspopup="menu"
            aria-expanded={isKindMenuOpen}
            onClick={() => setIsKindMenuOpen(isOpen => !isOpen)}
          >
            This is…
          </Button>
          <DropdownMenu
            isOpen={isKindMenuOpen}
            onClose={() => setIsKindMenuOpen(false)}
            triggerRef={kindRef}
            portal
            align="start"
            aria-label="This is"
            className="min-w-48 py-1"
          >
            {row.kindChoices.map(choice => (
              <MenuItem
                key={`${choice.term.key}:${choice.term.noun ?? ''}`}
                label={choice.label}
                description={kindChoiceNote(choice, row.term)}
                disabled={isSameKind(row.term, choice.term)}
                onClick={() => {
                  setIsKindMenuOpen(false);
                  actions.onKind(row.id, choice.term);
                }}
              />
            ))}
            {row.kindTag && (
              <MenuItem
                label="None"
                description="the math doesn't read it"
                onClick={() => {
                  setIsKindMenuOpen(false);
                  actions.onKind(row.id, undefined);
                }}
              />
            )}
          </DropdownMenu>
          <Button
            variant="ghost-danger"
            size="xs"
            className={ROW_ACTION}
            onClick={() => actions.onRemove(row.id)}
          >
            Remove
          </Button>
        </td>
      </tr>
    </Tooltip>
  );
});

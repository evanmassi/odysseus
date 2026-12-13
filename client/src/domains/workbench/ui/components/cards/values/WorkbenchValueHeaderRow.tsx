import { memo, useRef, type Ref } from 'react';

import { withGreekLetters } from '@odysseus/shared-schemas';
import { PaintBucket } from 'lucide-react';

import { Tooltip } from '@shared/ui';
import {
  TABLE_HEADER_BAND,
  TABLE_HEADER_RULE,
} from '@shared/ui/primitives/table/tableHeaderStyles';

import { useFocusReturn } from '../../../../hooks/useFocusReturn';
import { useTypedText } from '../../../../hooks/useTypedText';
import { focusItem } from '../../../../utils/dom/focusItem';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { termMeaning } from '../../../../utils/terms/termLookup';
import { capsKeepingGreek } from '../../board/capsKeepingGreek';
import { CARD_ICONS } from '../../board/cardIcons';

import { VALUE_HEAD_CELL, VALUE_NAME_CELL } from './valueTableStyles';
import { WorkbenchValueColumnFillCell } from './WorkbenchValueColumnFillCell';

import type { ValueOrigin, ValueTableColumn } from '../../../../utils/values/valueTable';

export interface ValueColumnActions {
  onEditColumn: (groupKey: string, column: ValueTableColumn | undefined) => void;
  onRenameColumn: (groupKey: string, column: ValueTableColumn, name: string) => void;
  onStartFill: (groupKey: string, column: ValueTableColumn | undefined) => void;
  onFillBlanks: (groupKey: string, column: ValueTableColumn, value: string, unit: string) => void;
}

interface ColumnFillInfo {
  unit: string;
  countIn: (unit: string) => number;
}

interface WorkbenchValueHeaderRowProps {
  groupKey: string;
  columns: readonly ValueTableColumn[];
  columnFills: Readonly<Record<string, ColumnFillInfo>>;
  editingColumnKey: string | undefined;
  fillingColumnKey: string | undefined;
  actions: ValueColumnActions;
}

const ORIGIN_MARK: Partial<
  Record<ValueOrigin, { icon: typeof CARD_ICONS.plateMap; note: string }>
> = {
  plate: { icon: CARD_ICONS.plateMap, note: 'Read from the labware' },
  materials: { icon: CARD_ICONS.materials, note: 'Read from Materials' },
  dilutions: { icon: CARD_ICONS.dilutions, note: 'Read from Dilutions' },
};

function ColumnNameField({
  label,
  onRename,
  onFinish,
  onClose,
}: {
  label: string;
  onRename: (name: string) => void;
  onFinish: () => void;
  onClose: () => void;
}) {
  const draft = useTypedText(typed => {
    if (typed.trim()) onRename(withGreekLetters(typed));
  });
  const finish = () => {
    draft.finish();
    onClose();
  };
  return (
    <input
      ref={focusOnMount}
      value={draft.typed ?? label}
      aria-label="Column name"
      spellCheck={false}
      className="inline-edit-field text-right"
      onChange={event => draft.type(event.target.value)}
      onBlur={finish}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        // PITFALL: Firefox sends the rest of this key press to the name that takes focus, which would open the box again.
        event.preventDefault();
        onFinish();
        finish();
      }}
    />
  );
}

function ColumnHeading({
  column,
  isEditing,
  nameRef,
  onFinish,
  onEdit,
  onRename,
}: {
  column: ValueTableColumn;
  isEditing: boolean;
  nameRef: Ref<HTMLButtonElement>;
  onFinish: () => void;
  onEdit: (column: ValueTableColumn | undefined) => void;
  onRename: (name: string) => void;
}) {
  const mark = ORIGIN_MARK[column.origin];
  const meaning = termMeaning(column.label);
  const hoverFor = (note: string) => [meaning, note].filter(Boolean).join(' · ');
  if (column.origin === 'worked') {
    const label = <span>{capsKeepingGreek(column.label)}</span>;
    return meaning ? <Tooltip content={meaning}>{label}</Tooltip> : label;
  }
  if (isEditing) {
    return (
      <ColumnNameField
        label={column.label}
        onRename={onRename}
        onFinish={onFinish}
        onClose={() => onEdit(undefined)}
      />
    );
  }
  if (mark) {
    const Icon = mark.icon;
    return (
      <Tooltip content={hoverFor(mark.note)}>
        <span className="inline-flex items-center gap-1.5">
          <Icon aria-hidden className="h-3 w-3 text-muted-foreground" />
          {capsKeepingGreek(column.label)}
        </span>
      </Tooltip>
    );
  }
  return (
    <Tooltip content={hoverFor('Rename this value on every row')}>
      <button
        ref={nameRef}
        type="button"
        data-focus-name
        data-align="end"
        className="inline-edit type-label"
        onClick={() => onEdit(column)}
      >
        {capsKeepingGreek(column.label)}
      </button>
    </Tooltip>
  );
}

function ColumnFillButton({
  column,
  count,
  onStart,
}: {
  column: ValueTableColumn;
  count: number;
  onStart: () => void;
}) {
  return (
    <Tooltip content={`Fill the ${count} empty with one value`}>
      <button
        type="button"
        data-focus-name
        aria-label={`Fill the empty ${column.label}`}
        className="text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover/head:opacity-100"
        onClick={onStart}
      >
        <PaintBucket aria-hidden className="h-3 w-3" />
      </button>
    </Tooltip>
  );
}

export const WorkbenchValueHeaderRow = memo(function WorkbenchValueHeaderRow({
  groupKey,
  columns,
  columnFills,
  editingColumnKey,
  fillingColumnKey,
  actions,
}: WorkbenchValueHeaderRowProps) {
  const { returnFocus, returnRef } = useFocusReturn();
  const finishedFillKey = useRef<string>();

  const landAfterFill = (columnKey: string) => (heading: HTMLTableCellElement | null) => {
    if (!heading || finishedFillKey.current !== columnKey) return;
    finishedFillKey.current = undefined;
    focusItem(heading);
  };

  return (
    <tr className={`relative ${TABLE_HEADER_BAND} ${TABLE_HEADER_RULE} after:z-[2]`}>
      <th
        className={`${VALUE_NAME_CELL} ${TABLE_HEADER_BAND} pl-5 type-label text-label-2xs font-semibold text-primary/80 dark:text-foreground/80`}
      >
        Name
      </th>
      {columns.map(column => {
        const fill = columnFills[column.key];
        const count = fill ? fill.countIn(fill.unit) : 0;
        const canFill = column.origin !== 'worked' && count > 0;
        if (canFill && fillingColumnKey === column.key) {
          return (
            <WorkbenchValueColumnFillCell
              key={column.key}
              countIn={fill.countIn}
              unit={fill.unit}
              onFinish={() => {
                finishedFillKey.current = column.key;
              }}
              onFill={(value, unit) => actions.onFillBlanks(groupKey, column, value, unit)}
              onClose={() => actions.onStartFill(groupKey, undefined)}
            />
          );
        }
        return (
          <th
            key={column.key}
            ref={landAfterFill(column.key)}
            className={`group/head ${VALUE_HEAD_CELL}`}
          >
            <span className="inline-flex items-center gap-1.5">
              {canFill && (
                <ColumnFillButton
                  column={column}
                  count={count}
                  onStart={() => actions.onStartFill(groupKey, column)}
                />
              )}
              <ColumnHeading
                column={column}
                isEditing={editingColumnKey === column.key}
                nameRef={returnRef}
                onFinish={returnFocus}
                onEdit={next => actions.onEditColumn(groupKey, next)}
                onRename={name => actions.onRenameColumn(groupKey, column, name)}
              />
            </span>
          </th>
        );
      })}
      <th className="w-px" />
    </tr>
  );
});

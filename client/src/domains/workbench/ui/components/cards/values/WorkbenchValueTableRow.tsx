import { memo, type MutableRefObject } from 'react';

import { withGreekLetters } from '@odysseus/shared-schemas';
import { Plus } from 'lucide-react';

import { Button, Tooltip } from '@shared/ui';
import { ROW_HOVER_GLOW, ROW_ZEBRA } from '@shared/ui/primitives/table/rowGlow';

import { useFocusReturn } from '../../../../hooks/useFocusReturn';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import {
  REMOVED_FROM_MATERIALS,
  SET_ASIDE_IN_MATERIALS,
} from '../../../../utils/materials/materialLookup';
import { canAddToRow } from '../../../../utils/values/valueTable';
import { WorkbenchIndicatorSwatch } from '../../board/WorkbenchIndicatorSwatch';
import { WorkbenchTreeRail } from '../../board/WorkbenchTreeRail';

import { NEEDED_TEXT, stickyBackground, VALUE_CELL, VALUE_NAME_CELL } from './valueTableStyles';
import { valueTooltipContent } from './valueTooltipContent';
import { WorkbenchValueCell, type ValueCellView } from './WorkbenchValueCell';

import type { ValueLanding } from './WorkbenchValueItem';
import type {
  ValueRowStatus,
  ValueCell,
  ValueTableColumn,
  ValueTableRow,
} from '../../../../utils/values/valueTable';

export interface FillOffer {
  cellId: string;
  count: number;
}

export interface ValueRowActions {
  onEditCell: (cellId: string | undefined) => void;
  onMoveEdit: (cellId: string, step: 1 | -1) => boolean;
  onEditName: (rowId: string | undefined) => void;
  onRename: (row: ValueTableRow, name: string) => void;
  onToggleAdd: (rowId: string) => void;
  onFillColumn: (row: ValueTableRow, column: ValueTableColumn) => void;
  onAddNeeded: (row: ValueTableRow, cell: ValueCell) => void;
  onFillOthers: () => void;
  onValueChange: (cell: ValueCell, value: string) => void;
  onUnitChange: (cell: ValueCell, unit: string) => void;
  onRemoveCell: (cell: ValueCell) => void;
  onRemoveRow: (row: ValueTableRow) => void;
}

interface WorkbenchValueTableRowProps {
  row: ValueTableRow;
  columns: readonly ValueTableColumn[];
  views: Readonly<Record<string, ValueCellView>>;
  isZebra: boolean;
  isNameCovering: boolean;
  editingCellId: string | undefined;
  fillOffer: FillOffer | undefined;
  isEditingName: boolean;
  isAdding: boolean;
  landingRef: MutableRefObject<ValueLanding | undefined>;
  actions: ValueRowActions;
}

const STATUS_NOTE: Readonly<Record<ValueRowStatus, string>> = {
  current: '',
  setAside: SET_ASIDE_IN_MATERIALS,
  removed: REMOVED_FROM_MATERIALS,
};

export const WorkbenchValueTableRow = memo(function WorkbenchValueTableRow({
  row,
  columns,
  views,
  isZebra,
  isNameCovering,
  editingCellId,
  fillOffer,
  isEditingName,
  isAdding,
  landingRef,
  actions,
}: WorkbenchValueTableRowProps) {
  const cellByColumn = new Map(row.cells.map(cell => [cell.columnKey, cell]));
  const canAdd = canAddToRow(row);
  const isNameEditable = row.valueRow !== undefined && row.status !== 'removed';
  const note = STATUS_NOTE[row.status];
  const { returnFocus, returnRef } = useFocusReturn();

  const nameContent = (
    <span className="flex items-center gap-2">
      <WorkbenchIndicatorSwatch swatch={row.swatch} />
      {isEditingName ? (
        <input
          ref={focusOnMount}
          defaultValue={row.name}
          placeholder={row.material ? 'Name' : 'Name this mix'}
          aria-label="Row name"
          spellCheck={false}
          className="inline-edit-field font-semibold text-foreground"
          onChange={event => actions.onRename(row, event.target.value)}
          onBlur={event => {
            const converted = withGreekLetters(event.target.value);
            if (converted !== event.target.value) actions.onRename(row, converted);
            actions.onEditName(undefined);
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== 'Escape') return;
            // PITFALL: Firefox sends the rest of this key press to the name that takes focus, which would open the box again.
            event.preventDefault();
            returnFocus();
            actions.onEditName(undefined);
          }}
        />
      ) : isNameEditable ? (
        <Tooltip content={row.material ? 'Renames it in Materials too' : undefined}>
          <button
            ref={returnRef}
            type="button"
            data-focus-name
            className="inline-edit text-left font-semibold text-foreground"
            onClick={() => actions.onEditName(row.id)}
          >
            {row.shownName || (
              <span className="font-normal text-muted-foreground">Name this mix</span>
            )}
          </button>
        </Tooltip>
      ) : (
        <span className={row.isSubRow ? 'text-muted-foreground' : 'font-semibold text-foreground'}>
          {row.shownName}
        </span>
      )}
      {note && <span className="text-label-xs text-muted-foreground">{note}</span>}
    </span>
  );

  return (
    <tr data-focus-item className={`group ${ROW_HOVER_GLOW.primary} ${isZebra ? ROW_ZEBRA : ''}`}>
      <td
        data-cell={!isEditingName || undefined}
        className={`${VALUE_NAME_CELL} ${row.isSubRow ? 'pl-10' : 'pl-5'}`}
        style={isNameCovering ? { background: stickyBackground(isZebra) } : undefined}
      >
        {row.rail.place !== 'none' && (
          <WorkbenchTreeRail place={row.rail.place} color={row.rail.color} />
        )}
        {nameContent}
      </td>
      {columns.map(column => {
        const cell = cellByColumn.get(column.key);
        if (cell?.linkedTo.kind === 'need') {
          return (
            <td key={column.key} data-cell className={VALUE_CELL}>
              <Tooltip
                content={valueTooltipContent([...views[cell.id].hoverLines, 'Click to add it'])}
              >
                <button
                  type="button"
                  data-align="end"
                  aria-label={`Add ${cell.fullName}`}
                  className={`inline-edit ${NEEDED_TEXT}`}
                  onClick={() => actions.onAddNeeded(row, cell)}
                >
                  needed
                </button>
              </Tooltip>
            </td>
          );
        }
        if (cell) {
          return (
            <WorkbenchValueCell
              key={column.key}
              cellId={cell.id}
              landingRef={landingRef}
              view={views[cell.id]}
              isEditing={editingCellId === cell.id}
              fillCount={fillOffer?.cellId === cell.id ? fillOffer.count : 0}
              onFillOthers={actions.onFillOthers}
              onEdit={isEditing => actions.onEditCell(isEditing ? cell.id : undefined)}
              onMoveEdit={step => actions.onMoveEdit(cell.id, step)}
              onValueChange={value => actions.onValueChange(cell, value)}
              onUnitChange={unit => actions.onUnitChange(cell, unit)}
              onRemove={() => actions.onRemoveCell(cell)}
            />
          );
        }
        const canFill = row.addableColumns.includes(column.key);
        return (
          <td key={column.key} data-cell className={`${VALUE_CELL} text-muted-foreground/40`}>
            {canFill ? (
              <Tooltip content={`Add ${column.label} for ${row.shownName}`}>
                <button
                  type="button"
                  aria-label={`Add ${column.label} for ${row.shownName}`}
                  className="font-mono text-data-sm hover:text-primary"
                  onClick={() => actions.onFillColumn(row, column)}
                >
                  ·
                </button>
              </Tooltip>
            ) : (
              <span className="font-mono text-data-sm">·</span>
            )}
          </td>
        );
      })}
      <td className="w-px whitespace-nowrap px-2 text-right">
        <span className="inline-flex items-center gap-1">
          {canAdd && (
            <Tooltip content={`Add a value to ${row.shownName || 'this mix'}`}>
              <button
                type="button"
                aria-label={`Add a value to ${row.shownName || 'this mix'}`}
                aria-expanded={isAdding}
                className={`p-1 text-muted-foreground hover:text-primary ${
                  isAdding
                    ? 'text-primary'
                    : 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100'
                }`}
                onClick={() => actions.onToggleAdd(row.id)}
              >
                <Plus aria-hidden className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          )}
          {row.valueRow && (
            <Button
              variant="ghost-danger"
              size="xs"
              className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
              onClick={() => actions.onRemoveRow(row)}
            >
              Remove
            </Button>
          )}
        </span>
      </td>
    </tr>
  );
});

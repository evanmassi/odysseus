import { useRef, type KeyboardEvent } from 'react';

import { ARROW_STEPS } from '../utils/dom/arrowSteps';
import { focusQuietly } from '../utils/dom/focusItem';
import { scrollToCell } from '../utils/dom/scrollToCell';

type Cell = HTMLTableCellElement;

interface ColumnRun {
  landedOn: Cell;
  table: HTMLTableElement | null;
  column: number;
}

const CLOSED_CELL = '[data-cell]';

const controlOf = (cell: Cell) =>
  cell.querySelector<HTMLElement>('[data-focus-name]:not(:disabled)') ??
  cell.querySelector<HTMLElement>('button:not(:disabled)');

function rowsIn(card: Element): Cell[][] {
  const rows = new Map<Element | null, Cell[]>();
  for (const cell of card.querySelectorAll<Cell>(CLOSED_CELL)) {
    rows.set(cell.parentElement, [...(rows.get(cell.parentElement) ?? []), cell]);
  }
  return [...rows.values()];
}

function cellAcrossFrom(cell: Cell, row: readonly Cell[]): Cell {
  const shown = controlOf(cell) ?? cell.firstElementChild ?? cell;
  const x = shown.getBoundingClientRect().left;
  const distanceTo = (candidate: Cell) => {
    const { left, right } = candidate.getBoundingClientRect();
    return Math.max(left - x, x - right, 0);
  };
  return row.reduce((nearest, candidate) =>
    distanceTo(candidate) < distanceTo(nearest) ? candidate : nearest
  );
}

function focusCell(cell: Cell): void {
  const control = controlOf(cell);
  if (!control) cell.tabIndex = -1;
  focusQuietly(control ?? cell, { preventScroll: true });
  scrollToCell(cell);
}

export function useCellKeyboard() {
  const columnRun = useRef<ColumnRun>();

  const moveToRow = (row: readonly Cell[], cell: Cell): Cell => {
    const table = cell.closest('table');
    const run =
      columnRun.current?.landedOn === cell ? columnRun.current : { table, column: cell.cellIndex };
    const nextTable = row[0].closest('table');
    const column =
      nextTable === table ? cell.cellIndex : nextTable === run.table ? run.column : undefined;
    const next = row.find(candidate => candidate.cellIndex === column) ?? cellAcrossFrom(cell, row);
    columnRun.current = { ...run, landedOn: next };
    return next;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = ARROW_STEPS[event.key];
    const isModified = event.ctrlKey || event.altKey || event.shiftKey || event.metaKey;
    if (!step || isModified || event.defaultPrevented || !(event.target instanceof Element)) return;
    const cell = event.target.closest<Cell>(CLOSED_CELL);
    if (!cell) return;
    event.preventDefault();
    const [rowStep, columnStep] = step;
    const rows = rowsIn(event.currentTarget);
    const at = rows.findIndex(row => row.includes(cell));
    const row = rows.find((_, index) => index === at + rowStep);
    if (!row) return;
    const next = rowStep
      ? moveToRow(row, cell)
      : row.find((_, index) => index === row.indexOf(cell) + columnStep);
    if (next) focusCell(next);
  };

  return { onKeyDown };
}

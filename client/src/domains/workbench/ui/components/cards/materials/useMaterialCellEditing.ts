import { useCallback, useMemo, useRef, useState } from 'react';

export interface MaterialCell {
  itemId: string;
  key: string;
}

export interface MaterialCellEditing {
  cell: MaterialCell | undefined;
  start: (cell: MaterialCell) => void;
  finish: (cell: MaterialCell) => void;
  move: (cell: MaterialCell, step: 1 | -1) => boolean;
  stop: () => void;
}

export const isSameCell = (a: MaterialCell | undefined, b: MaterialCell | undefined): boolean =>
  !!a && !!b && a.itemId === b.itemId && a.key === b.key;

export function useMaterialCellEditing(
  order: readonly MaterialCell[],
  onLeave: (cell: MaterialCell, enteredWith: string) => void,
  readValue: (cell: MaterialCell) => string
): MaterialCellEditing {
  const [cell, setCell] = useState<MaterialCell>();
  const current = useRef<MaterialCell>();
  const enteredWith = useRef('');
  const latestOrder = useRef(order);
  latestOrder.current = order;

  const show = useCallback(
    (next: MaterialCell | undefined) => {
      const left = current.current;
      const leftWith = enteredWith.current;
      if (isSameCell(left, next)) return;
      current.current = next;
      enteredWith.current = next ? readValue(next) : '';
      setCell(next);
      if (left) onLeave(left, leftWith);
    },
    [onLeave, readValue]
  );

  const finish = useCallback(
    (expected: MaterialCell) => {
      if (isSameCell(current.current, expected)) show(undefined);
    },
    [show]
  );

  const move = useCallback(
    (from: MaterialCell, step: 1 | -1) => {
      const cells = latestOrder.current;
      const at = cells.findIndex(candidate => isSameCell(candidate, from));
      const next = at < 0 ? undefined : cells[at + step];
      if (next) show(next);
      return !!next;
    },
    [show]
  );

  const stop = useCallback(() => show(undefined), [show]);

  return useMemo(
    () => ({ cell, start: show, finish, move, stop }),
    [cell, show, finish, move, stop]
  );
}

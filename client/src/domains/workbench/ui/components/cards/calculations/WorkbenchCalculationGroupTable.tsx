import { useRef } from 'react';

import { useElementWidth } from '../../../../hooks/useElementWidth';

import { WorkbenchCalculationAnswerTable } from './WorkbenchCalculationAnswerTable';
import { WorkbenchCalculationWorkedOutRow } from './WorkbenchCalculationWorkedOutRow';

import type { CalculationTableRowView } from './WorkbenchCalculationTableRow';

export interface WorkedOutTableView {
  columns: readonly string[];
  rows: readonly CalculationTableRowView[];
}

interface WorkbenchCalculationGroupTableProps {
  table: WorkedOutTableView;
  shortName: (name: string) => string;
}

const LABEL_WIDTH = 200;
const ANSWER_WIDTH = 110;

export function WorkbenchCalculationGroupTable({
  table: { columns, rows },
  shortName,
}: WorkbenchCalculationGroupTableProps) {
  const roomRef = useRef<HTMLDivElement>(null);
  const roomWidth = useElementWidth(roomRef);
  const isTooNarrow = roomWidth > 0 && roomWidth < LABEL_WIDTH + columns.length * ANSWER_WIDTH;
  return (
    <div ref={roomRef}>
      {isTooNarrow ? (
        rows.map(row => (
          <section key={row.key} aria-label={row.label} className="pb-2">
            <p className="px-2 pb-0.5 pt-1 text-body-sm font-semibold text-foreground">
              {row.label}
              {row.note && <span className="font-normal text-muted-foreground"> · {row.note}</span>}
            </p>
            {row.lines.map(
              (line, column) =>
                line && (
                  <WorkbenchCalculationWorkedOutRow
                    key={line.id}
                    line={line}
                    shortName={shortName}
                    label={columns[column]}
                  />
                )
            )}
          </section>
        ))
      ) : (
        <WorkbenchCalculationAnswerTable columns={columns} rows={rows} hasLabelColumn />
      )}
    </div>
  );
}

import { capsKeepingGreek } from '../../board/capsKeepingGreek';
import { META_LABEL } from '../../board/metaLabelClass';

import {
  WorkbenchCalculationTableRow,
  type CalculationTableRowView,
} from './WorkbenchCalculationTableRow';

import type { PlateSwatchOf } from '../../../../utils/plateMap/plateSwatches';

interface WorkbenchCalculationAnswerTableProps {
  columns: readonly string[];
  rows: readonly CalculationTableRowView[];
  swatchOf?: PlateSwatchOf;
  hasLabelColumn?: boolean;
}

const HEAD_CELL = `${META_LABEL} px-2 pb-1 align-bottom font-normal`;

export function WorkbenchCalculationAnswerTable({
  columns,
  rows,
  swatchOf,
  hasLabelColumn = false,
}: WorkbenchCalculationAnswerTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {hasLabelColumn && <td />}
            {columns.map((column, index) => (
              <th
                key={column}
                className={`${HEAD_CELL} ${
                  hasLabelColumn
                    ? 'text-right'
                    : `whitespace-nowrap pr-3 ${index ? 'w-px pl-3 text-right' : 'pl-2 text-left'}`
                }`}
              >
                {capsKeepingGreek(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <WorkbenchCalculationTableRow
              key={row.key}
              row={row}
              columnCount={columns.length}
              isZebra={index % 2 === 1}
              swatch={swatchOf?.(row.subject)}
              hasLabelColumn={hasLabelColumn}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

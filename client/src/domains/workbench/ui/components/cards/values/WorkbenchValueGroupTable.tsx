import { useMemo, useState, type MutableRefObject, type ReactNode } from 'react';

import { ScrollArea } from '@shared/ui';

import { columnUnit, fillTargets } from '../../../../utils/values/valueFill';
import { WorkbenchTreeRail } from '../../board/WorkbenchTreeRail';
import { HORIZONTAL_SCROLL } from '../materials/materialTableStyles';
import { WorkbenchMaterialSection } from '../materials/WorkbenchMaterialSection';

import { WorkbenchValueHeaderRow, type ValueColumnActions } from './WorkbenchValueHeaderRow';
import {
  WorkbenchValueTableRow,
  type FillOffer,
  type ValueRowActions,
} from './WorkbenchValueTableRow';

import type { ValueCellView } from './WorkbenchValueCell';
import type { ValueLanding } from './WorkbenchValueItem';
import type { ValueTableGroup, ValueTableRow } from '../../../../utils/values/valueTable';

interface WorkbenchValueGroupTableProps {
  group: ValueTableGroup;
  viewsByRow: Readonly<Record<string, Readonly<Record<string, ValueCellView>>>>;
  editingCellId: string | undefined;
  editingNameRowId: string | undefined;
  editingColumnKey: string | undefined;
  fillingColumnKey: string | undefined;
  fillOffer: FillOffer | undefined;
  addingRowId: string | undefined;
  landingRef: MutableRefObject<ValueLanding | undefined>;
  actions: ValueRowActions;
  columnActions: ValueColumnActions;
  renderAdder: (row: ValueTableRow) => ReactNode;
  looseValues?: ReactNode;
  looseCount?: number;
}

export function WorkbenchValueGroupTable({
  group,
  viewsByRow,
  editingCellId,
  editingNameRowId,
  editingColumnKey,
  fillingColumnKey,
  fillOffer,
  addingRowId,
  landingRef,
  actions,
  columnActions,
  renderAdder,
  looseValues,
  looseCount = 0,
}: WorkbenchValueGroupTableProps) {
  const [isScrolled, setIsScrolled] = useState(false);
  const mainRowCount = group.rows.filter(row => !row.isSubRow).length;
  const span = group.columns.length + 2;
  const columnFills = useMemo(
    () =>
      Object.fromEntries(
        group.columns.map(column => [
          column.key,
          {
            unit: columnUnit(group, column.key),
            countIn: (unit: string) => fillTargets(group, column.key, unit).length,
          },
        ])
      ),
    [group]
  );

  return (
    <WorkbenchMaterialSection title={group.label} count={mainRowCount + looseCount} isAccented>
      <ScrollArea
        options={HORIZONTAL_SCROLL}
        events={{
          scroll: instance => setIsScrolled(instance.elements().viewport.scrollLeft > 0),
        }}
      >
        <table className="border-collapse">
          <thead>
            <WorkbenchValueHeaderRow
              groupKey={group.key}
              columns={group.columns}
              columnFills={columnFills}
              editingColumnKey={editingColumnKey}
              fillingColumnKey={fillingColumnKey}
              actions={columnActions}
            />
          </thead>
          <tbody>
            {group.rows.flatMap((row, index) => [
              <WorkbenchValueTableRow
                key={row.id}
                row={row}
                columns={group.columns}
                views={viewsByRow[row.id]}
                isZebra={index % 2 === 1}
                isNameCovering={isScrolled}
                editingCellId={
                  row.cells.some(cell => cell.id === editingCellId) ? editingCellId : undefined
                }
                fillOffer={
                  row.cells.some(cell => cell.id === fillOffer?.cellId) ? fillOffer : undefined
                }
                isEditingName={editingNameRowId === row.id}
                isAdding={addingRowId === row.id}
                landingRef={landingRef}
                actions={actions}
              />,
              ...(addingRowId === row.id
                ? [
                    <tr key={`${row.material?.id ?? row.id}:add`}>
                      <td data-focus-item colSpan={span} className="relative pb-2 pl-5 pr-3">
                        {(row.rail.place === 'start' || row.rail.place === 'middle') && (
                          <WorkbenchTreeRail place="passing" color={row.rail.color} />
                        )}
                        {renderAdder(row)}
                      </td>
                    </tr>,
                  ]
                : []),
            ])}
          </tbody>
        </table>
      </ScrollArea>
      {looseValues}
    </WorkbenchMaterialSection>
  );
}

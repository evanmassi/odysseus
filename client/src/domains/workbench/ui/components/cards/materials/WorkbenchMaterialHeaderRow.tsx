import { memo, type RefObject } from 'react';

import { capsKeepingGreek } from '../../board/capsKeepingGreek';

import {
  MATERIAL_HEAD_CELL,
  MATERIAL_HEAD_CELL_RIGHT,
  MATERIAL_HEAD_PINNED_END,
  MATERIAL_HEAD_PINNED_START,
  MATERIAL_HEAD_ROW,
} from './materialTableStyles';
import { WorkbenchMaterialAddFieldButton } from './WorkbenchMaterialAddFieldButton';
import { WorkbenchMaterialHideColumnButton } from './WorkbenchMaterialHideColumnButton';

import type { FieldDefinition } from '@odysseus/shared-schemas';

export interface MaterialSectionActions {
  hideColumn: (group: string, fieldKey: string) => void;
  toggleFieldMenu: (group: string) => void;
}

interface WorkbenchMaterialHeaderRowProps {
  group: string;
  columns: readonly FieldDefinition[];
  labels: readonly string[];
  isFieldMenuOpen: boolean;
  fieldButtonRef: RefObject<HTMLButtonElement>;
  actions: MaterialSectionActions;
}

const isSameHeader = (a: WorkbenchMaterialHeaderRowProps, b: WorkbenchMaterialHeaderRowProps) =>
  a.group === b.group &&
  a.isFieldMenuOpen === b.isFieldMenuOpen &&
  a.fieldButtonRef === b.fieldButtonRef &&
  a.actions === b.actions &&
  a.columns.length === b.columns.length &&
  a.columns.every((column, index) => column === b.columns[index]) &&
  a.labels.every((label, index) => label === b.labels[index]);

export const WorkbenchMaterialHeaderRow = memo(function WorkbenchMaterialHeaderRow({
  group,
  columns,
  labels,
  isFieldMenuOpen,
  fieldButtonRef,
  actions,
}: WorkbenchMaterialHeaderRowProps) {
  return (
    <thead>
      <tr className={MATERIAL_HEAD_ROW}>
        <th className={`${MATERIAL_HEAD_PINNED_START} ${MATERIAL_HEAD_CELL}`}>Name</th>
        <th className={MATERIAL_HEAD_CELL}>Type</th>
        {columns.map((column, index) => {
          const isNumber = column.kind === 'number';
          const hideButton = (
            <WorkbenchMaterialHideColumnButton
              label={labels[index]}
              isBeforeLabel={isNumber}
              onHide={() => actions.hideColumn(group, column.key)}
            />
          );
          return (
            <th
              key={column.key}
              data-focus-item
              className={isNumber ? MATERIAL_HEAD_CELL_RIGHT : MATERIAL_HEAD_CELL}
            >
              {isNumber && hideButton}
              {capsKeepingGreek(labels[index])}
              {!isNumber && hideButton}
            </th>
          );
        })}
        <th className={MATERIAL_HEAD_CELL}>Used in</th>
        <th className={`${MATERIAL_HEAD_PINNED_END} ${MATERIAL_HEAD_CELL_RIGHT} w-px`}>
          <WorkbenchMaterialAddFieldButton
            buttonRef={fieldButtonRef}
            isOpen={isFieldMenuOpen}
            onToggle={() => actions.toggleFieldMenu(group)}
          />
        </th>
      </tr>
    </thead>
  );
}, isSameHeader);

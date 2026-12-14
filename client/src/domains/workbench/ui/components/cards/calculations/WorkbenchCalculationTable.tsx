import { memo } from 'react';

import { WorkbenchCalculationAnswerTable } from './WorkbenchCalculationAnswerTable';
import { WorkbenchCalculationSectionHeader } from './WorkbenchCalculationSectionHeader';
import { WorkbenchCalculationSettingsButton } from './WorkbenchCalculationSettingsButton';

import type { CalculationTableRowView } from './WorkbenchCalculationTableRow';
import type { WorkedOutSettings } from './WorkbenchCalculationWorkedOutGroup';
import type { CardTarget } from '../../../../utils/cards/createCard';
import type { PlateSwatchOf } from '../../../../utils/plateMap/plateSwatches';

interface WorkbenchCalculationTableProps {
  title: string;
  columns: readonly string[];
  rows: readonly CalculationTableRowView[];
  settings: WorkedOutSettings | undefined;
  swatchOf: PlateSwatchOf;
  onShow: (target: CardTarget) => void;
}

export const WorkbenchCalculationTable = memo(function WorkbenchCalculationTable({
  title,
  columns,
  rows,
  settings,
  swatchOf,
  onShow,
}: WorkbenchCalculationTableProps) {
  return (
    <section className="min-w-0 break-inside-avoid">
      <WorkbenchCalculationSectionHeader title={title}>
        {settings && <WorkbenchCalculationSettingsButton settings={settings} onShow={onShow} />}
      </WorkbenchCalculationSectionHeader>
      <WorkbenchCalculationAnswerTable columns={columns} rows={rows} swatchOf={swatchOf} />
    </section>
  );
});

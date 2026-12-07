import { META_LABEL } from '../../board/metaLabelClass';
import { WorkbenchMaterialPick } from '../../board/WorkbenchMaterialPick';

import type { SelectOption } from '@shared/ui';

interface WorkbenchDilutionDiluentFieldProps {
  materialId: string | undefined;
  placeholder: string;
  options: SelectOption[];
  clear: { label: string; onClear: () => void } | undefined;
  onPick: (materialId: string) => void;
  onCreate: (name: string) => void;
  isInline?: boolean;
}

export function WorkbenchDilutionDiluentField({
  materialId,
  placeholder,
  options,
  clear,
  onPick,
  onCreate,
  isInline = false,
}: WorkbenchDilutionDiluentFieldProps) {
  return (
    <div className={isInline ? 'flex items-center gap-2' : 'flex flex-col gap-1'}>
      <span className={META_LABEL}>Diluent</span>
      <WorkbenchMaterialPick
        label="Diluent"
        placeholder={placeholder}
        newLabel="New diluent…"
        example="RPMI 1640"
        options={options}
        value={materialId}
        isQuiet={false}
        className="w-44"
        clear={clear}
        onPick={onPick}
        onCreate={onCreate}
      />
    </div>
  );
}

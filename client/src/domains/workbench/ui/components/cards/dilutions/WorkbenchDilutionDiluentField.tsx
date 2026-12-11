import { META_LABEL } from '../../board/metaLabelClass';
import { WorkbenchMaterialSelector } from '../../board/WorkbenchMaterialSelector';

import type { MaterialKnowledge } from '../../../../utils/materials/materialGuesser';
import type { SelectOption } from '@shared/ui';

interface WorkbenchDilutionDiluentFieldProps {
  materialId: string | undefined;
  placeholder: string;
  options: SelectOption[];
  clear: { label: string; onClear: () => void } | undefined;
  onPick: (materialId: string) => void;
  onCreate: (name: string, known: MaterialKnowledge) => void;
}

export function WorkbenchDilutionDiluentField({
  materialId,
  placeholder,
  options,
  clear,
  onPick,
  onCreate,
}: WorkbenchDilutionDiluentFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <span className={META_LABEL}>Diluent</span>
      <WorkbenchMaterialSelector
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

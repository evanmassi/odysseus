import { Select } from '@shared/ui';

interface WorkbenchFlowCytometryStainingSelectorProps {
  value: string;
  stainings: readonly string[];
  label: string;
  onPick: (staining: string) => void;
}

export function WorkbenchFlowCytometryStainingSelector({
  value,
  stainings,
  label,
  onPick,
}: WorkbenchFlowCytometryStainingSelectorProps) {
  return (
    <span className="inline-edit">
      <Select
        size="xs"
        isQuiet
        value={value || null}
        placeholder="Pick"
        className="w-32"
        options={stainings.map(staining => ({ value: staining, label: staining }))}
        aria-label={label}
        onChange={staining => onPick(String(staining ?? ''))}
      />
    </span>
  );
}

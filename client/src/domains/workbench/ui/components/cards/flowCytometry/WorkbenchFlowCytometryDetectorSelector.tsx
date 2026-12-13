import { Select, type SelectOption } from '@shared/ui';

interface WorkbenchFlowCytometryDetectorSelectorProps {
  value?: string;
  placeholder?: string;
  options: SelectOption[];
  label: string;
  onPick: (detectorId: string) => void;
}

export function WorkbenchFlowCytometryDetectorSelector({
  value,
  placeholder,
  options,
  label,
  onPick,
}: WorkbenchFlowCytometryDetectorSelectorProps) {
  return (
    <span className="inline-block w-[4.5rem]">
      <Select
        size="xs"
        isQuiet
        value={value ?? null}
        placeholder={placeholder}
        options={options}
        aria-label={label}
        renderValue={([picked]) => (
          <span className="font-semibold text-foreground">{picked?.value}</span>
        )}
        onChange={detectorId => onPick(String(detectorId))}
      />
    </span>
  );
}

import type { ReactNode, Ref } from 'react';

import { Input, Tooltip } from '@shared/ui';

import { termMeaning } from '../../../utils/terms/termLookup';

import { META_LABEL } from './metaLabelClass';

import type { Setting } from '../../../utils/values/valueSettings';

interface WorkbenchSettingProps {
  label: string;
  unit?: string;
  children: ReactNode;
}

interface WorkbenchSettingInputProps {
  label: string;
  value: string;
  placeholder?: string;
  isInvalid?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
}

export function WorkbenchSettingLabel({ label }: { label: string }) {
  const meaning = termMeaning(label);
  const text = <span className={META_LABEL}>{label}</span>;
  return meaning ? <Tooltip content={meaning}>{text}</Tooltip> : text;
}

export function WorkbenchSetting({ label, unit, children }: WorkbenchSettingProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <WorkbenchSettingLabel label={label} />
      <span className="flex min-w-0 items-center gap-1.5 text-body-sm text-muted-foreground">
        {children}
        {unit}
      </span>
    </div>
  );
}

export function WorkbenchSettingInput({
  label,
  value,
  placeholder,
  isInvalid = false,
  inputRef,
  onChange,
  onFocus,
  onBlur,
}: WorkbenchSettingInputProps) {
  return (
    <span className="w-16">
      <Input
        ref={inputRef}
        size="xs"
        fullWidth
        state={isInvalid ? 'error' : 'default'}
        value={value}
        placeholder={placeholder}
        aria-label={label}
        inputClassName="text-right font-mono"
        onValueChange={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    </span>
  );
}

interface WorkbenchSettingControlProps {
  label: string;
  setting: Setting;
  placeholder?: string;
  onChange: (value: string) => void;
}

export function WorkbenchSettingControl({
  label,
  setting,
  placeholder,
  onChange,
}: WorkbenchSettingControlProps) {
  return setting.edit.kind === 'readOnly' ? (
    <Tooltip content={setting.edit.hint}>
      <span className="font-mono text-data text-foreground">{setting.value}</span>
    </Tooltip>
  ) : (
    <WorkbenchSettingInput
      label={label}
      value={setting.value}
      placeholder={placeholder}
      onChange={onChange}
    />
  );
}

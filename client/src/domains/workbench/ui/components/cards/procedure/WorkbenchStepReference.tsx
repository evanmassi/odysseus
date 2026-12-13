import { Tooltip } from '@shared/ui';

import { referenceToneClass } from './stepReferenceTone';

import type { NameDisplay } from '../../../../utils/formulas/nameDisplay';

interface WorkbenchStepReferenceProps {
  display: NameDisplay;
}

export function WorkbenchStepReference({ display }: WorkbenchStepReferenceProps) {
  return (
    <Tooltip content={display.label}>
      <span className={`cursor-help ${referenceToneClass(display)}`}>{display.text}</span>
    </Tooltip>
  );
}

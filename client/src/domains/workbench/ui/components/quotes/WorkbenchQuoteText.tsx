import { Tooltip } from '@shared/ui';

import { quoteToneClass } from './quoteToneClass';

import type { NameDisplay } from '../../../utils/formulas/nameDisplay';

interface WorkbenchQuoteTextProps {
  display: NameDisplay;
}

export function WorkbenchQuoteText({ display }: WorkbenchQuoteTextProps) {
  return (
    <Tooltip content={display.label}>
      <span className={`cursor-help ${quoteToneClass(display)}`}>{display.text}</span>
    </Tooltip>
  );
}

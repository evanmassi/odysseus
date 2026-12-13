import type { KeyboardEvent } from 'react';

const TAB_STOPS = 'input, [tabindex="0"]';

export function isTabbingOut({ key, shiftKey, target, currentTarget }: KeyboardEvent): boolean {
  if (key !== 'Tab') return false;
  const isInOpenList = !currentTarget.contains(target as Node);
  const stops = [...currentTarget.querySelectorAll(TAB_STOPS)];
  return isInOpenList || target === (shiftKey ? stops[0] : stops.at(-1));
}

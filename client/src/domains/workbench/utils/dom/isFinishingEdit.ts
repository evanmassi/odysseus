import type { KeyboardEvent } from 'react';

export function isFinishingEdit({ key, target }: KeyboardEvent): boolean {
  const isPressingButton = target instanceof HTMLButtonElement;
  return key === 'Escape' || (key === 'Enter' && !isPressingButton);
}

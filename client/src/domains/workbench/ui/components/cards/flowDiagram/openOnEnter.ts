import type { KeyboardEvent } from 'react';

export const openOnEnter = (open: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  open();
};

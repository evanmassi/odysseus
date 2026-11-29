const FRESH_FLASH_MS = 1500;

const FRESH_FLASH: Keyframe[] = [
  {
    backgroundColor: 'hsl(var(--primary) / 0.3)',
    boxShadow: '0 0 14px hsl(var(--primary) / 0.45)',
  },
  { backgroundColor: 'transparent', boxShadow: 'none' },
];

const PINNED_FRESH_FLASH: Keyframe[] = [
  { backgroundColor: 'hsl(var(--primary) / 0.3)' },
  { backgroundColor: 'hsl(var(--card))' },
];

const PINNED_CELLS = '.row-pinned-start, .row-pinned-end';

export function flashFresh(element: Element | null | undefined): void {
  const timing = { duration: FRESH_FLASH_MS, easing: 'ease-out' };
  element?.animate(FRESH_FLASH, timing);
  element?.querySelectorAll(PINNED_CELLS).forEach(cell => cell.animate(PINNED_FRESH_FLASH, timing));
}

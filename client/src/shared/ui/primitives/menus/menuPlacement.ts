import type { CSSProperties } from 'react';

export type MenuSide = 'below' | 'right';
export type MenuAlign = 'start' | 'end';

interface MenuSize {
  width: number;
  height: number;
}

export interface MenuPlacement {
  style: CSSProperties;
  isAbove: boolean;
}

const TRIGGER_GAP: Record<MenuSide, number> = { below: 4, right: 8 };
const VIEWPORT_MARGIN = 8;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function placeMenu(
  trigger: DOMRect,
  menu: MenuSize,
  side: MenuSide,
  align: MenuAlign
): MenuPlacement {
  const viewportHeight = window.innerHeight;
  const maxLeft = window.innerWidth - menu.width - VIEWPORT_MARGIN;

  if (side === 'right') {
    const maxHeight = viewportHeight - 2 * VIEWPORT_MARGIN;
    const lowestTop = viewportHeight - Math.min(menu.height, maxHeight) - VIEWPORT_MARGIN;
    return {
      style: {
        left: clamp(trigger.right + TRIGGER_GAP.right, VIEWPORT_MARGIN, maxLeft),
        top: clamp(trigger.top, VIEWPORT_MARGIN, lowestTop),
        maxHeight,
      },
      isAbove: false,
    };
  }

  const roomBelow = viewportHeight - trigger.bottom - TRIGGER_GAP.below - VIEWPORT_MARGIN;
  const roomAbove = trigger.top - TRIGGER_GAP.below - VIEWPORT_MARGIN;
  const isAbove = menu.height > roomBelow && roomAbove > roomBelow;
  const maxHeight = isAbove ? roomAbove : roomBelow;
  const top = isAbove
    ? trigger.top - TRIGGER_GAP.below - Math.min(menu.height, maxHeight)
    : trigger.bottom + TRIGGER_GAP.below;
  const left = align === 'start' ? trigger.left : trigger.right - menu.width;
  return { style: { left: clamp(left, VIEWPORT_MARGIN, maxLeft), top, maxHeight }, isAbove };
}

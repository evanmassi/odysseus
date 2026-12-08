import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { placeMenu } from './menuPlacement';

const triggerAt = (left: number, top: number, width = 80, height = 24) =>
  new DOMRect(left, top, width, height);

describe('placeMenu', () => {
  const realSize = { width: window.innerWidth, height: window.innerHeight };

  beforeEach(() => {
    Object.assign(window, { innerWidth: 1000, innerHeight: 800 });
  });

  afterEach(() => {
    Object.assign(window, { innerWidth: realSize.width, innerHeight: realSize.height });
  });

  it('opens below the trigger when the menu fits there', () => {
    const placed = placeMenu(triggerAt(100, 100), { width: 200, height: 300 }, 'below', 'start');
    expect(placed.isAbove).toBe(false);
    expect(placed.style).toMatchObject({ left: 100, top: 128 });
  });

  it('opens above when the menu runs past the bottom and there is more room above', () => {
    const placed = placeMenu(triggerAt(100, 700), { width: 200, height: 300 }, 'below', 'start');
    expect(placed.isAbove).toBe(true);
    expect(placed.style).toMatchObject({ top: 396 });
  });

  it('caps the height to the room it gets so a long menu scrolls instead of leaving the screen', () => {
    const placed = placeMenu(triggerAt(100, 400), { width: 200, height: 1200 }, 'below', 'start');
    const top = placed.style.top as number;
    const maxHeight = placed.style.maxHeight as number;
    expect(top).toBeGreaterThanOrEqual(8);
    expect(top + maxHeight).toBeLessThanOrEqual(792);
  });

  it('lines up its right edge with the trigger when aligned to the end, staying inside the window', () => {
    expect(
      placeMenu(triggerAt(500, 100), { width: 200, height: 100 }, 'below', 'end').style
    ).toMatchObject({ left: 380 });
    expect(
      placeMenu(triggerAt(950, 100, 40), { width: 200, height: 100 }, 'below', 'start').style
    ).toMatchObject({ left: 792 });
  });

  it('opens to the right of the trigger and moves up to fit a menu near the bottom', () => {
    const placed = placeMenu(
      triggerAt(0, 700, 48, 48),
      { width: 220, height: 400 },
      'right',
      'start'
    );
    expect(placed.style).toMatchObject({ left: 56, top: 392 });
  });
});

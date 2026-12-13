import { act, render, screen } from '@testing-library/react';

import { useInsertTrayStore } from './insertTrayStore';
import { INSERT_TRAY_ATTRIBUTE } from './trayFocus';
import { WorkbenchNameTray } from './WorkbenchNameTray';

import type { MockInstance } from 'vitest';

const WINDOW_HEIGHT = 800;
const SHORT = 200;
const TALL = 450;

let trayHeight: number;
let resized: Map<Element, () => void>;
let offsetHeight: MockInstance<[], number>;

function openTrayBeside(top: number, bottom: number) {
  const anchor = document.createElement('div');
  anchor.getBoundingClientRect = () => new DOMRect(40, top, 300, bottom - top);
  useInsertTrayStore.setState({ isOpen: true });
  useInsertTrayStore.getState().focusTarget({
    element: anchor,
    anchor,
    mode: 'formula',
    insert: () => undefined,
    placeCaretAt: () => undefined,
    leave: () => undefined,
  });
  render(<WorkbenchNameTray />);
}

const tray = () => {
  const element = screen
    .getByRole('textbox', { name: 'Search the insert list' })
    .closest<HTMLElement>(`[${INSERT_TRAY_ATTRIBUTE}]`);
  if (!element) throw new Error('no tray');
  return element;
};

function changeTrayHeight(height: number) {
  trayHeight = height;
  act(() => resized.get(tray())?.());
}

function shownEdges() {
  const { top, bottom, maxHeight } = tray().style;
  const height = Math.min(trayHeight, parseFloat(maxHeight || String(trayHeight)));
  return top
    ? { top: parseFloat(top), bottom: parseFloat(top) + height }
    : {
        top: WINDOW_HEIGHT - parseFloat(bottom) - height,
        bottom: WINDOW_HEIGHT - parseFloat(bottom),
      };
}

beforeEach(() => {
  resized = new Map();
  vi.stubGlobal('innerHeight', WINDOW_HEIGHT);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly onResize: () => void) {}
      observe(element: Element) {
        resized.set(element, this.onResize);
      }
      disconnect() {
        resized.clear();
      }
    }
  );
  offsetHeight = vi
    .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute(INSERT_TRAY_ATTRIBUTE) ? trayHeight : 0;
    });
});

afterEach(() => {
  vi.unstubAllGlobals();
  offsetHeight.mockRestore();
  useInsertTrayStore.setState({ target: undefined, isOpen: false });
});

describe('where the name tray sits', () => {
  it('moves above its field when it grows past the bottom of the window', () => {
    trayHeight = SHORT;
    openTrayBeside(540, 570);
    expect(shownEdges().top).toBeGreaterThan(570);
    changeTrayHeight(TALL);
    expect(shownEdges().bottom).toBeLessThan(540);
    expect(shownEdges().top).toBeGreaterThanOrEqual(0);
  });

  it('stays against its field, on the same side, when a search shortens it', () => {
    trayHeight = TALL;
    openTrayBeside(540, 570);
    const { bottom } = shownEdges();
    changeTrayHeight(SHORT);
    expect(shownEdges().bottom).toBe(bottom);
  });

  it('never covers its field or leaves the window when neither side has room', () => {
    trayHeight = TALL;
    openTrayBeside(380, 410);
    const { top, bottom } = shownEdges();
    expect(top >= 410 || bottom <= 380).toBe(true);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(WINDOW_HEIGHT);
  });
});

import { renderHook } from '@testing-library/react';

import { usePanelPosition } from './usePanelPosition';

describe('a panel beside what it edits', () => {
  it('follows when that moves without the panel changing size', () => {
    const panelRef = { current: document.createElement('div') };
    let top = 100;
    const anchorOf = () => new DOMRect(10, top, 20, 20);
    const place = (anchor: DOMRect) => ({ left: anchor.right, top: anchor.top });
    const { result, rerender } = renderHook(() => usePanelPosition(panelRef, anchorOf, place));
    expect(result.current).toEqual({ left: 30, top: 100 });
    top = 150;
    rerender();
    expect(result.current).toEqual({ left: 30, top: 150 });
  });
});

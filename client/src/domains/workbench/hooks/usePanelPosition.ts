import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

const GAP = 12;
const MARGIN = 8;
const OFF_SCREEN: CSSProperties = { left: -9999, top: 0 };

type PlacePanel = (anchor: DOMRect, panel: HTMLElement) => CSSProperties;

export function placeBeside(anchor: DOMRect, panel: HTMLElement): CSSProperties {
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  const fitsRight = anchor.right + GAP + width <= window.innerWidth - MARGIN;
  const fitsLeft = anchor.left - GAP - width >= MARGIN;
  const left = fitsRight
    ? anchor.right + GAP
    : fitsLeft
      ? anchor.left - GAP - width
      : Math.max(MARGIN, Math.min(anchor.left, window.innerWidth - width - MARGIN));
  const top = fitsRight || fitsLeft ? anchor.top : anchor.bottom + MARGIN;
  return { left, top: Math.max(MARGIN, Math.min(top, window.innerHeight - height - MARGIN)) };
}

export function usePanelPosition(
  panelRef: RefObject<HTMLElement>,
  anchorOf: () => DOMRect | undefined,
  place: PlacePanel
): CSSProperties {
  const [panelPosition, setPanelPosition] = useState(OFF_SCREEN);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const update = () => {
      const anchor = anchorOf();
      if (anchor && panel) setPanelPosition(place(anchor, panel));
    };
    update();
    const observer = new ResizeObserver(update);
    if (panel) observer.observe(panel);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [panelRef, anchorOf, place]);

  return panelPosition;
}

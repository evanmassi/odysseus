import { useCallback, useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

import { shallow } from 'zustand/shallow';

const GAP = 12;
const MARGIN = 8;
const OFF_SCREEN: CSSProperties = { left: -9999, top: 0 };

const isAnythingSliding = () =>
  document
    .getAnimations()
    .some(
      animation =>
        animation instanceof CSSTransition && animation.transitionProperty === 'transform'
    );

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

  const update = useCallback(() => {
    const anchor = anchorOf();
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const next = place(anchor, panel);
    setPanelPosition(current => (shallow(current, next) ? current : next));
  }, [panelRef, anchorOf, place]);

  useLayoutEffect(update);

  useLayoutEffect(() => {
    let frame = 0;
    const followSlide = () => {
      cancelAnimationFrame(frame);
      update();
      if (isAnythingSliding()) frame = requestAnimationFrame(followSlide);
    };
    const observer = new ResizeObserver(update);
    if (panelRef.current) observer.observe(panelRef.current);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    document.addEventListener('transitionrun', followSlide);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      document.removeEventListener('transitionrun', followSlide);
    };
  }, [panelRef, update]);

  return panelPosition;
}

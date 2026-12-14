const WELL = '[data-well-key]';

interface PointerPlace {
  target: EventTarget;
  currentTarget: HTMLElement;
  clientX: number;
  clientY: number;
}

function distanceTo(element: HTMLElement, x: number, y: number): number {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
}

export function wellKeyUnder({ target, currentTarget, clientX, clientY }: PointerPlace): string {
  const pressed = target instanceof Element ? target.closest<HTMLElement>(WELL) : null;
  const isReplicate = pressed !== null && pressed !== currentTarget;
  const [nearest = currentTarget] = isReplicate
    ? [pressed]
    : [...currentTarget.querySelectorAll<HTMLElement>(WELL)].sort(
        (a, b) => distanceTo(a, clientX, clientY) - distanceTo(b, clientX, clientY)
      );
  return nearest.dataset['wellKey'] ?? '';
}

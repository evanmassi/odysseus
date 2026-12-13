export function selectionBox(root: HTMLElement, keys: ReadonlySet<string>): DOMRect | undefined {
  const rects = [...root.querySelectorAll<HTMLElement>('[data-well-key]')]
    .filter(element => keys.has(element.dataset['wellKey'] ?? ''))
    .map(element => element.getBoundingClientRect());
  if (!rects.length) return undefined;
  const left = Math.min(...rects.map(rect => rect.left));
  const top = Math.min(...rects.map(rect => rect.top));
  return new DOMRect(
    left,
    top,
    Math.max(...rects.map(rect => rect.right)) - left,
    Math.max(...rects.map(rect => rect.bottom)) - top
  );
}

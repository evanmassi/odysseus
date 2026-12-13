function ignoreClick(event: MouseEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

// PITFALL: releasing the mouse also clicks whatever was pressed, right after mouseup; when no click follows, the listener must not wait for a later one.
export function ignoreNextClick(): void {
  document.addEventListener('click', ignoreClick, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', ignoreClick, true));
}

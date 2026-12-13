const ITEM_NAME = '[data-focus-name]:not(:disabled), [role="tab"]';
const OPEN_TAB = '[role="tab"][aria-selected="true"]';

export const FOCUS_ITEM = '[data-focus-item]';

const keepFromHoverText = (event: Event) => event.stopPropagation();

// PITFALL: a hover text opens on focus and stays until focus leaves, so this focus never reaches the ones around the element.
export function focusQuietly(element: HTMLElement, options?: FocusOptions): void {
  element.addEventListener('focusin', keepFromHoverText);
  element.focus(options);
  element.removeEventListener('focusin', keepFromHoverText);
}

// PITFALL: an item whose name is a text box takes focus itself; inside the box Ctrl+Z would no longer undo the removal.
export function focusItem(item: HTMLElement | null, options?: FocusOptions): void {
  if (!item) return;
  const name = item.querySelector<HTMLElement>(ITEM_NAME);
  const openTab = name?.closest('[role="tablist"]')?.querySelector<HTMLElement>(OPEN_TAB);
  if (!name) item.tabIndex = -1;
  focusQuietly(openTab ?? name ?? item, options);
}

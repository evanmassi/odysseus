const isPinned = (cell: Element | null) =>
  cell !== null && getComputedStyle(cell).position === 'sticky';

function sidewaysScrollerOf(element: HTMLElement): HTMLElement | undefined {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const isScrollable = getComputedStyle(parent).overflowX !== 'visible';
    if (isScrollable && parent.scrollWidth > parent.clientWidth) return parent;
  }
  return undefined;
}

export function scrollToCell(cell: HTMLTableCellElement): void {
  cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const row = cell.parentElement;
  const scroller = sidewaysScrollerOf(cell);
  if (!row || !scroller || isPinned(cell)) return;
  const { left, right } = cell.getBoundingClientRect();
  const [first, last] = [row.firstElementChild, row.lastElementChild];
  const shownFrom = first && isPinned(first) ? first.getBoundingClientRect().right : left;
  const shownTo = last && isPinned(last) ? last.getBoundingClientRect().left : right;
  const isUnderName = left < shownFrom;
  // PITFALL: pinned columns lie over the cells that scroll beneath them, so a cell can be in view and still be covered.
  if (isUnderName) scroller.scrollLeft -= shownFrom - left;
  else if (right > shownTo) scroller.scrollLeft += Math.min(right - shownTo, left - shownFrom);
}

import { useEffect, useRef } from 'react';

import { FOCUS_ITEM, focusItem, focusQuietly } from '../utils/dom/focusItem';
import { isTypingIn } from '../utils/dom/textEntry';

interface TrailStep {
  node: HTMLElement;
  before: readonly HTMLElement[];
  after: readonly HTMLElement[];
}

const LANDING: FocusOptions = { preventScroll: true };

const childrenOf = (parent: Element) => [...parent.children] as HTMLElement[];

function trailFrom(focused: HTMLElement): TrailStep[] {
  const trail: TrailStep[] = [];
  let node = focused;
  while (node.parentElement && node.parentElement !== document.body) {
    const siblings = childrenOf(node.parentElement);
    const at = siblings.indexOf(node);
    trail.push({
      node,
      before: siblings.slice(0, at).reverse(),
      after: siblings.slice(at + 1),
    });
    node = node.parentElement;
  }
  return trail;
}

const isShownItem = (element: HTMLElement) => element.isConnected && element.matches(FOCUS_ITEM);

function itemsInside(element: HTMLElement): HTMLElement[] {
  if (!element.isConnected) return [];
  return [...element.querySelectorAll<HTMLElement>(FOCUS_ITEM)].filter(
    item => !element.contains(item.parentElement?.closest(FOCUS_ITEM) ?? null)
  );
}

function nearestItem(trail: readonly TrailStep[]): HTMLElement | undefined {
  let hasItemGone = false;
  for (const { node, before, after } of trail) {
    const isItem = node.matches(FOCUS_ITEM);
    if (isItem && node.isConnected) return node;
    hasItemGone ||= isItem;
    if (!hasItemGone) continue;
    const next = after.find(isShownItem);
    const previous = before.find(isShownItem);
    const nearest = isItem
      ? (next ?? previous)
      : (previous ??
        next ??
        before
          .map(itemsInside)
          .find(items => items.length)
          ?.at(-1) ??
        after.flatMap(itemsInside).at(0));
    if (nearest) return nearest;
  }
  return undefined;
}

export function useFocusAfterRemoval<Root extends HTMLElement>() {
  const rootRef = useRef<Root>(null);

  useEffect(() => {
    let trail: readonly TrailStep[] = [];
    let left: EventTarget | undefined;
    let headingTo: EventTarget | null = null;

    // PITFALL: browsers may also report a removed element, or one behind a dialog, as left; the user left neither.
    const forgetLeft = () => {
      const isLeftByUser = left instanceof Element && left.isConnected && !left.closest('[inert]');
      if (isLeftByUser && document.activeElement !== left) trail = [];
      left = undefined;
    };

    const follow = () => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused !== document.body) {
        const isInWorkbench =
          !!rootRef.current?.contains(focused) || focused.closest(FOCUS_ITEM) !== null;
        headingTo = null;
        if (isInWorkbench) trail = trailFrom(focused);
        return;
      }
      // PITFALL: a box that saves as it's left changes the page while focus is between two places, with nothing removed.
      if (headingTo instanceof Element && headingTo.isConnected) return;
      forgetLeft();
      const last = trail.at(0)?.node;
      const isStillThere = last?.isConnected && !isTypingIn(last);
      const landing = isStillThere ? last : nearestItem(trail);
      // PITFALL: the page stays inert until a closing dialog lets go of it, and an inert element refuses focus.
      if (landing?.closest('[inert]')) return;
      trail = [];
      if (!landing) return;
      if (isStillThere) focusQuietly(landing, LANDING);
      else focusItem(landing, LANDING);
    };

    const leave = ({ target, relatedTarget }: FocusEvent) => {
      headingTo = relatedTarget;
      if (relatedTarget !== null || target === null) return;
      left = target;
      queueMicrotask(forgetLeft);
    };

    const observer = new MutationObserver(follow);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['inert'],
    });
    document.addEventListener('focusin', follow, true);
    document.addEventListener('focusout', leave, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', follow, true);
      document.removeEventListener('focusout', leave, true);
    };
  }, []);

  return rootRef;
}

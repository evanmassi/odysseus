import { useCallback, useRef } from 'react';

import { focusQuietly } from '../utils/dom/focusItem';

export function useFocusReturn() {
  const isReturning = useRef(false);

  const returnFocus = useCallback(() => {
    isReturning.current = true;
  }, []);

  const returnRef = useCallback((element: HTMLElement | null) => {
    if (!element || !isReturning.current) return;
    isReturning.current = false;
    focusQuietly(element);
  }, []);

  return { returnFocus, returnRef };
}

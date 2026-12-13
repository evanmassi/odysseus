import { useCallback, useRef } from 'react';

export function useFocusReturn() {
  const isReturning = useRef(false);

  const returnFocus = useCallback(() => {
    isReturning.current = true;
  }, []);

  const returnRef = useCallback((element: HTMLElement | null) => {
    if (!element || !isReturning.current) return;
    isReturning.current = false;
    element.focus();
  }, []);

  return { returnFocus, returnRef };
}

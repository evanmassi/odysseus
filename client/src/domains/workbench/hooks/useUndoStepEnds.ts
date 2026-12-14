import { useEffect } from 'react';

import { useWorkbenchStore } from '../stores/workbenchStore';
import { isTypingIn } from '../utils/dom/textEntry';

const KEYS_LEAVING_A_BOX = new Set(['Enter', 'Escape', 'Tab']);

const NOTHING_TO_END = () => undefined;

const isCommand = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) && !event.altKey && event.key.length === 1;

export function useUndoStepEnds() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let endLastStep = NOTHING_TO_END;
    const finishPending = () => {
      clearTimeout(timer);
      endLastStep();
      endLastStep = NOTHING_TO_END;
    };
    // PITFALL: leaving a box saves or tidies what was typed in it, so the step ends once that press or key has been handled, not before.
    const endOnceHandled = (startsTyping: () => boolean = () => false) => {
      finishPending();
      endLastStep = () => {
        if (!startsTyping()) useWorkbenchStore.getState().endUndoStep();
      };
      timer = setTimeout(finishPending);
    };
    const onPointerDown = () => endOnceHandled();
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTypingIn(event.target)) endOnceHandled(() => isTypingIn(document.activeElement));
      else if (KEYS_LEAVING_A_BOX.has(event.key) || isCommand(event)) endOnceHandled();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
}

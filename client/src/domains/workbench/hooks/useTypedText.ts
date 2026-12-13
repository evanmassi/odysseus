import { useCallback, useEffect, useRef, useState } from 'react';

import { whileProtocolStaysOpen } from '../stores/workbenchStore';

export function useTypedText(save: (typed: string) => void) {
  const [typed, setTyped] = useState<string>();
  const unsaved = useRef<string>();
  const latestSave = useRef(save);
  latestSave.current = save;

  const type = useCallback((text: string) => {
    unsaved.current = text;
    setTyped(text);
  }, []);

  const finish = useCallback(() => {
    const text = unsaved.current;
    if (text === undefined) return;
    unsaved.current = undefined;
    setTyped(undefined);
    latestSave.current(text);
  }, []);

  const discard = useCallback(() => {
    unsaved.current = undefined;
    setTyped(undefined);
  }, []);

  // PITFALL: a box removed by Tab or a click on another cell gets no blur (React drops blurs fired mid-commit), so unmount saves.
  useEffect(() => whileProtocolStaysOpen(finish), [finish]);

  return { typed, type, finish, discard };
}

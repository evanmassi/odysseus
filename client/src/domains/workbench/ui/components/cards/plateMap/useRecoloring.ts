import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';

export function useRecoloring() {
  const [recoloringId, setRecoloringId] = useState<string>();
  const swatchRef = useRef<HTMLElement>();

  const close = () => {
    setRecoloringId(undefined);
    swatchRef.current?.focus();
  };

  return {
    recoloringId,
    toggle: (id: string, { currentTarget }: MouseEvent<HTMLElement>) => {
      swatchRef.current = currentTarget;
      setRecoloringId(recoloringId === id ? undefined : id);
    },
    close,
    closeOnPick: (apply: (color: string) => void) => (color: string) => {
      apply(color);
      close();
    },
    closeOnEscape: (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || recoloringId === undefined) return;
      event.preventDefault();
      close();
    },
  };
}

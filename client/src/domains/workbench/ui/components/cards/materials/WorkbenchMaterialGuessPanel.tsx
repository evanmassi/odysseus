import { useCallback, useRef } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';

import { createPortal } from 'react-dom';

import { usePanelPosition } from '../../../../hooks/usePanelPosition';
import { POPOUT_PANEL } from '../../board/popoutPanelClass';

interface WorkbenchMaterialGuessPanelProps {
  anchorRef: RefObject<HTMLElement>;
  children: ReactNode;
}

const PANEL_GAP_PX = 6;

function placeBelow(anchor: DOMRect): CSSProperties {
  return { left: anchor.left, top: anchor.bottom + PANEL_GAP_PX, width: anchor.width };
}

export function WorkbenchMaterialGuessPanel({
  anchorRef,
  children,
}: WorkbenchMaterialGuessPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const anchorOf = useCallback(() => anchorRef.current?.getBoundingClientRect(), [anchorRef]);
  const panelPosition = usePanelPosition(panelRef, anchorOf, placeBelow);

  return createPortal(
    <div
      ref={panelRef}
      role="presentation"
      className={POPOUT_PANEL}
      style={panelPosition}
      onMouseDown={event => {
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      }}
    >
      {children}
    </div>,
    document.body
  );
}

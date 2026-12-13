import { useState, useRef, useEffect, useLayoutEffect, type RefObject } from 'react';

import { createPortal } from 'react-dom';

import { useMenuKeyboardNavigation, useResolvedTheme } from '@shared/hooks';

import { placeMenu, type MenuAlign, type MenuPlacement, type MenuSide } from './menuPlacement';

type DropdownMotion =
  | 'reveal'
  | 'slide-down'
  | 'slide-up'
  | 'slide-right'
  | 'slide-left'
  | 'instant';

const MOTION_CLASSES: Record<DropdownMotion, { in: string; out: string }> = {
  reveal: { in: 'animate-dropdown-reveal-in', out: 'animate-dropdown-reveal-out' },
  'slide-down': { in: 'animate-dropdown-slide-down-in', out: 'animate-dropdown-slide-down-out' },
  'slide-up': { in: 'animate-dropdown-slide-up-in', out: 'animate-dropdown-slide-up-out' },
  'slide-right': { in: 'animate-dropdown-slide-right-in', out: 'animate-dropdown-slide-right-out' },
  'slide-left': { in: 'animate-dropdown-slide-left-in', out: 'animate-dropdown-slide-left-out' },
  instant: { in: 'animate-dropdown-instant-in', out: 'animate-dropdown-instant-out' },
};

interface DropdownMenuProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLElement>;
  portal?: boolean;
  side?: MenuSide;
  align?: MenuAlign;
  motion?: DropdownMotion;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  'aria-label'?: string;
}

export function DropdownMenu({
  isOpen,
  onClose,
  triggerRef,
  portal = false,
  side = 'below',
  align = 'end',
  motion = 'reveal',
  className = '',
  style,
  children,
  'aria-label': ariaLabel,
}: DropdownMenuProps) {
  const theme = useResolvedTheme();
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [placement, setPlacement] = useState<MenuPlacement>();
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlacedByTrigger = portal && !!triggerRef;

  useLayoutEffect(() => {
    if (isOpen) {
      if (closeTimeoutRef.current) {
        clearTimeout(closeTimeoutRef.current);
        closeTimeoutRef.current = null;
      }
      setVisible(true);
    } else if (visible) {
      closeTimeoutRef.current = setTimeout(() => setVisible(false), 200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- visible is read but intentionally excluded to avoid canceling our own close timeout
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !visible || !isPlacedByTrigger) return;
    const place = () => {
      const trigger = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      const list = listRef.current;
      if (!trigger || !menu || !list) return;
      const fullHeight = menu.offsetHeight - list.clientHeight + list.scrollHeight;
      setPlacement(
        placeMenu(trigger, { width: menu.offsetWidth, height: fullHeight }, side, align)
      );
    };
    place();
    const observer = new ResizeObserver(place);
    if (listRef.current) observer.observe(listRef.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [isOpen, visible, isPlacedByTrigger, triggerRef, side, align]);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef?.current?.contains(target)) return;
      // PITFALL: closing returns focus to the trigger, which would flash its tooltip just before this press takes focus elsewhere.
      if (menuRef.current?.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
      onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose, triggerRef]);

  const { handleKeyDown, handleBlur } = useMenuKeyboardNavigation({
    menuRef,
    triggerRef,
    isOpen,
    onClose,
  });

  if (!visible) return null;

  const isClosing = !isOpen && visible;
  const shownMotion = placement?.isAbove && motion === 'slide-down' ? 'slide-up' : motion;
  const motionClass = MOTION_CLASSES[shownMotion];
  const animationClass = isClosing ? motionClass.out : motionClass.in;

  const alignClass = portal ? '' : align === 'start' ? 'left-0' : 'right-0';
  const positionClass = portal ? 'fixed z-popover' : 'absolute z-50';
  const placedClass = isPlacedByTrigger ? 'flex flex-col' : '';

  const menu = (
    <div
      ref={menuRef}
      role="menu"
      data-theme={theme}
      aria-label={ariaLabel}
      aria-hidden={!isOpen}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      className={`${positionClass} ${placedClass} isolate bg-popover shadow-lg border border-border py-1.5 ${theme === 'dark' ? 'after:absolute after:inset-0 after:bg-scanlines after:pointer-events-none after:opacity-40 after:mix-blend-multiply' : ''} ${alignClass} ${animationClass} ${className}`}
      style={isPlacedByTrigger ? { left: 0, top: 0, ...style, ...placement?.style } : style}
    >
      {isPlacedByTrigger ? (
        <div ref={listRef} className="min-h-0 overflow-y-auto">
          {children}
        </div>
      ) : (
        children
      )}
    </div>
  );

  if (portal) return createPortal(menu, document.body);
  return menu;
}

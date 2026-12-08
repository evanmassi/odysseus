import { useState, useRef, useCallback } from 'react';

import { MoreVertical } from 'lucide-react';

import { DropdownMenu } from './DropdownMenu';
import { MenuDivider } from './MenuDivider';
import { MenuItem } from './MenuItem';

import type { OverflowMenuProps } from './types';

export function OverflowMenu({
  items,
  dividerBefore = [],
  size = 'md',
  'aria-label': ariaLabel = 'More actions',
}: OverflowMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleToggle = () => {
    setIsOpen(prev => !prev);
  };

  const sizeClasses = size === 'sm' ? 'p-0.5' : 'p-1';
  const iconSize = size === 'sm' ? 14 : 16;

  const dividerSet = new Set(dividerBefore);

  if (items.length === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className={`text-muted-foreground hover:text-secondary-foreground hover:bg-accent rounded transition-colors ${sizeClasses}`}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <MoreVertical size={iconSize} />
      </button>

      <DropdownMenu
        isOpen={isOpen}
        onClose={handleClose}
        triggerRef={triggerRef}
        portal
        motion="slide-down"
        aria-label={ariaLabel}
        className="min-w-40"
      >
        {items.map((item, index) => (
          <div key={item.label}>
            {dividerSet.has(item.label) && index > 0 && <MenuDivider />}
            <MenuItem
              icon={item.icon}
              label={item.label}
              onClick={() => {
                item.onClick();
                handleClose();
              }}
              danger={item.danger}
              warning={item.warning}
              disabled={item.disabled}
            />
          </div>
        ))}
      </DropdownMenu>
    </>
  );
}

import { Fragment, useRef, useState } from 'react';

import { Plus, Trash2, type LucideIcon } from 'lucide-react';

import { DropdownMenu } from '@shared/ui';

import { RAIL_HEADING } from './cardRailStyles';
import { WorkbenchCardRailItem } from './WorkbenchCardRailItem';

export interface RailShownEntry {
  id: string;
  label: string;
  hint: string;
}

export interface RailShownSection {
  id: string;
  heading: string;
  entries: RailShownEntry[];
  canRemove: boolean;
}

interface WorkbenchCardRailShowMenuProps {
  icon: LucideIcon;
  label: string;
  hint: string;
  menuLabel: string;
  newLabel: string;
  newHint: string;
  sections: readonly RailShownSection[];
  onNew: (railItem: HTMLButtonElement | undefined) => void;
  onShow: (id: string, railItem: HTMLButtonElement | undefined) => void;
  onRemove: (entry: RailShownEntry) => void;
}

const MENU_HEADING = `${RAIL_HEADING} block pt-3`;

export function WorkbenchCardRailShowMenu({
  icon,
  label,
  hint,
  menuLabel,
  newLabel,
  newHint,
  sections,
  onNew,
  onShow,
  onRemove,
}: WorkbenchCardRailShowMenuProps) {
  const railItemRef = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  const press = (railItem: HTMLButtonElement) => {
    if (isOpen) return close();
    if (!sections.length) return onNew(railItem);
    railItemRef.current = railItem;
    setIsOpen(true);
  };

  const pick = (act: (railItem: HTMLButtonElement | undefined) => void) => () => {
    close();
    act(railItemRef.current ?? undefined);
  };

  return (
    <>
      <WorkbenchCardRailItem
        icon={icon}
        label={label}
        hint={hint}
        isExpanded={sections.length ? isOpen : undefined}
        onPick={press}
      />
      <DropdownMenu
        isOpen={isOpen}
        onClose={close}
        triggerRef={railItemRef}
        portal
        side="right"
        motion="slide-right"
        aria-label={menuLabel}
        className="min-w-[200px] max-w-sm py-1"
      >
        <WorkbenchCardRailItem
          icon={Plus}
          label={newLabel}
          hint={newHint}
          isMenuItem
          onPick={pick(onNew)}
        />
        {sections.map(section => (
          <Fragment key={section.id}>
            <span className={MENU_HEADING}>{section.heading}</span>
            {section.entries.map(entry => (
              <div key={entry.id} className="group relative">
                <WorkbenchCardRailItem
                  icon={icon}
                  label={entry.label}
                  hint={entry.hint}
                  isMenuItem
                  onPick={pick(railItem => onShow(entry.id, railItem))}
                />
                {section.canRemove && (
                  <button
                    type="button"
                    role="menuitem"
                    aria-label={`Remove ${entry.label}`}
                    className="absolute right-1 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center text-muted-foreground opacity-0 hover:text-danger-text focus-visible:opacity-100 group-hover:opacity-100"
                    onMouseDown={event => event.preventDefault()}
                    onClick={pick(() => onRemove(entry))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </Fragment>
        ))}
      </DropdownMenu>
    </>
  );
}

import { useRef, useState, type ReactNode } from 'react';

import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';

import { DropdownMenu, MenuDivider, MenuItem, Tooltip } from '@shared/ui';

import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { KIT_PARTS_LABEL } from '../../../../utils/materials/materialKits';
import { nameUnderKit } from '../../../../utils/materials/usualKitParts';
import { ADD_ICON } from '../../board/addIconClass';
import { META_LABEL } from '../../board/metaLabelClass';
import { TREE_BRANCH_INDENT, TREE_RAIL_X, WorkbenchTreeRail } from '../../board/WorkbenchTreeRail';

import { MATERIAL_PINNED_END, MATERIAL_PINNED_NAME } from './materialTableStyles';

import type { FieldChoice } from '../../../../utils/materials/materialSectionFields';
import type { MaterialItem } from '@odysseus/shared-schemas';

export interface KitPartsActions {
  addPart: (kitId: string, name: string) => void;
  addDefaults: (kitId: string, names: readonly string[]) => void;
  toggleFold: (kitId: string) => void;
  close: (kitId: string) => void;
  fieldChoices: (part: MaterialItem) => FieldChoice[];
  toggleField: (partId: string, key: string) => void;
  addCustomField: (partId: string, label: string) => void;
  togglePin: (group: string, key: string) => void;
  pinnedKeys: (group: string) => ReadonlySet<string>;
}

interface WorkbenchMaterialKitPartsProps {
  kit: MaterialItem;
  partCount: number;
  hasRows: boolean;
  span: number;
  railColor: string | undefined;
  isFolded: boolean;
  isJustOpened: boolean;
  defaults: readonly string[];
  kitLabel: string;
  actions: KitPartsActions;
  children: ReactNode;
}

const HEAD_CELL =
  'whitespace-nowrap px-4 py-1.5 text-left type-label text-label-2xs font-semibold text-muted-foreground first:pl-5';
const HEADINGS = ['Name', 'Type', 'Lot', 'Used in'];
const RAIL_LEFT = -TREE_BRANCH_INDENT;
const MENU_GAP = 4;

export function WorkbenchMaterialKitParts({
  kit,
  partCount,
  hasRows,
  span,
  railColor,
  isFolded,
  isJustOpened,
  defaults,
  kitLabel,
  actions,
  children,
}: WorkbenchMaterialKitPartsProps) {
  const [draft, setDraft] = useState('');
  const [menuAt, setMenuAt] = useState<{ top: number; left: number }>();
  const defaultsButtonRef = useRef<HTMLButtonElement>(null);
  const FoldIcon = isFolded ? ChevronRight : ChevronDown;

  const addDefaults = (names: readonly string[]) => {
    setMenuAt(undefined);
    actions.addDefaults(kit.id, names);
  };

  const toggleDefaults = () => {
    const button = defaultsButtonRef.current?.getBoundingClientRect();
    const isOpening = !menuAt && !!button;
    setMenuAt(isOpening ? { top: button.bottom + MENU_GAP, left: button.left } : undefined);
  };

  const addDraft = () => {
    if (!draft.trim()) return;
    actions.addPart(kit.id, draft.trim());
    setDraft('');
  };

  return (
    <tr>
      <td colSpan={span} className="pb-3 pr-4" style={{ paddingLeft: TREE_RAIL_X }}>
        <div className="w-max" style={{ paddingLeft: TREE_BRANCH_INDENT }}>
          <div className="relative flex items-center gap-2 pb-0.5 pt-1">
            {partCount > 0 && !isFolded && (
              <WorkbenchTreeRail place="passing" color={railColor} left={RAIL_LEFT} />
            )}
            <button
              type="button"
              aria-expanded={!isFolded}
              className={`inline-flex items-center gap-1 ${META_LABEL} hover:text-foreground`}
              onClick={() => actions.toggleFold(kit.id)}
            >
              <FoldIcon aria-hidden className="h-3.5 w-3.5" />
              {KIT_PARTS_LABEL}
            </button>
            <span aria-hidden className="text-muted-foreground">
              ·
            </span>
            <span className="font-mono text-data-sm text-muted-foreground">{partCount}</span>
            {partCount === 0 && (
              <Tooltip content="Close this empty list">
                <button
                  type="button"
                  aria-label={`Close the ${KIT_PARTS_LABEL} list of ${kit.name}`}
                  className="text-muted-foreground hover:text-danger-text"
                  onClick={() => actions.close(kit.id)}
                >
                  <X aria-hidden className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            )}
            {defaults.length > 0 && (
              <>
                <button
                  ref={defaultsButtonRef}
                  type="button"
                  aria-expanded={!!menuAt}
                  className={`ml-3 inline-flex items-center gap-1 type-label text-label-2xs transition-colors hover:text-foreground ${
                    menuAt ? 'text-foreground' : 'text-foreground/55'
                  }`}
                  onClick={toggleDefaults}
                >
                  <Plus aria-hidden className={ADD_ICON} />
                  Default · {defaults.length}
                </button>
                <DropdownMenu
                  isOpen={!!menuAt}
                  onClose={() => setMenuAt(undefined)}
                  triggerRef={defaultsButtonRef}
                  portal
                  aria-label={`Default parts of ${kit.name}`}
                  className="min-w-56 normal-case tracking-normal"
                  style={menuAt}
                >
                  {defaults.length > 1 && (
                    <>
                      <MenuItem
                        label={`Add all ${defaults.length}`}
                        onClick={() => addDefaults(defaults)}
                      />
                      <MenuDivider />
                    </>
                  )}
                  {defaults.map(name => (
                    <MenuItem
                      key={name}
                      label={nameUnderKit(name, kitLabel)}
                      onClick={() => addDefaults([name])}
                    />
                  ))}
                </DropdownMenu>
              </>
            )}
          </div>
          {!isFolded && (
            <>
              {hasRows && (
                <table className="border-collapse">
                  <thead>
                    <tr>
                      {HEADINGS.map((heading, index) => (
                        <th
                          key={heading}
                          className={
                            index === 0 ? `${HEAD_CELL} ${MATERIAL_PINNED_NAME}` : HEAD_CELL
                          }
                        >
                          {heading}
                        </th>
                      ))}
                      <th className={`${HEAD_CELL} ${MATERIAL_PINNED_END} w-px`} />
                    </tr>
                  </thead>
                  <tbody>{children}</tbody>
                </table>
              )}
              <span className="inline-edit mt-1 flex">
                <input
                  ref={isJustOpened ? focusOnMount : undefined}
                  value={draft}
                  placeholder="Add a part: a name, or a material already listed"
                  aria-label={`Add a part to ${kit.name}`}
                  spellCheck={false}
                  autoComplete="off"
                  className="w-full text-body-sm text-foreground placeholder:text-muted-foreground"
                  onChange={event => setDraft(event.target.value)}
                  onKeyDown={event => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    addDraft();
                  }}
                />
              </span>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

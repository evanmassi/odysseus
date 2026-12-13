import { useRef, useState } from 'react';

import { Combine, Copy, Eraser, Pencil, Plus, X } from 'lucide-react';

import { Button, DropdownMenu, HeaderStrip, MenuItem, Tab, Tooltip } from '@shared/ui';

import { useFocusReturn } from '../../../../hooks/useFocusReturn';
import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { WorkbenchTabStrip } from '../../board/WorkbenchTabStrip';

import { WorkbenchLabwarePickerPanel } from './WorkbenchLabwarePickerPanel';
import { WorkbenchPlateFormatSelector } from './WorkbenchPlateFormatSelector';

import type { LabwareType } from '../../../../utils/plateMap/labwareCatalog';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type { PlateFormat } from '@odysseus/shared-schemas';

export interface PlateMapTabLabel {
  id: string;
  name: string;
  kind: string;
  ownName: string;
  format?: PlateFormat;
}

interface WorkbenchPlateMapControlsProps {
  card: ShownPlateMap;
  tabs: readonly PlateMapTabLabel[];
  activeId: string;
  onShowTab: (id: string) => void;
  onRenameTab: (id: string, name: string) => void;
  onRemovePlate: (id: string) => void;
  onChangeFormat: (id: string, format: PlateFormat) => void;
  onRemovePlateMap: () => void;
  canClearTab: boolean;
  onClearTab: () => void;
  onToggleReplicatesAsOne: () => void;
  onSetCount: (type: LabwareType, count: number) => void;
  onDuplicate: (place: DuplicateAs) => void;
  editLabel: string | undefined;
  onEdit: () => void;
}

export type DuplicateAs = 'tab' | 'card';

export function WorkbenchPlateMapControls({
  card,
  tabs,
  activeId,
  onShowTab,
  onRenameTab,
  onRemovePlate,
  onChangeFormat,
  onRemovePlateMap,
  canClearTab,
  onClearTab,
  onToggleReplicatesAsOne,
  onSetCount,
  onDuplicate,
  editLabel,
  onEdit,
}: WorkbenchPlateMapControlsProps) {
  const addLabwareRef = useRef<HTMLButtonElement>(null);
  const duplicateRef = useRef<HTMLButtonElement>(null);
  const { returnFocus, returnRef } = useFocusReturn();
  const [isPicking, setIsPicking] = useState(false);
  const [isDuplicateMenuOpen, setIsDuplicateMenuOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string>();
  const active = tabs.find(tab => tab.id === activeId);
  const isPlateTab = !!active?.format;
  const isLastTab = tabs.length === 1;
  const removeTab = (tab: PlateMapTabLabel) =>
    isLastTab ? onRemovePlateMap() : onRemovePlate(tab.id);

  const finishRename = (id: string, name: string) => {
    setRenamingId(undefined);
    onRenameTab(id, name);
  };

  return (
    <HeaderStrip className="-mx-3 flex items-center gap-2 px-3">
      <WorkbenchTabStrip value={activeId} ids={tabs.map(tab => tab.id)} onChange={onShowTab}>
        {tabs.map(tab =>
          tab.id === renamingId ? (
            <input
              key={tab.id}
              ref={focusOnMount}
              defaultValue={tab.ownName}
              placeholder={tab.name}
              aria-label="Tab name"
              spellCheck={false}
              className="w-40 bg-transparent px-3 py-2 type-name text-label-sm text-foreground outline-none"
              onFocus={event => event.currentTarget.select()}
              onBlur={event => finishRename(tab.id, event.currentTarget.value)}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return;
                // PITFALL: Firefox sends the rest of this key press to the tab that takes focus.
                event.preventDefault();
                returnFocus();
                if (event.key === 'Enter') event.currentTarget.blur();
                else setRenamingId(undefined);
              }}
            />
          ) : (
            <span
              key={tab.id}
              data-focus-item
              role="presentation"
              onDoubleClick={() => setRenamingId(tab.id)}
              onKeyDown={event => {
                if (event.key === 'F2') setRenamingId(tab.id);
              }}
            >
              <Tab
                ref={returnRef}
                id={tab.id}
                trailing={
                  tab.id === activeId && (!!tab.format || isLastTab) ? (
                    <>
                      {tab.format && (
                        <WorkbenchPlateFormatSelector
                          format={tab.format}
                          onChange={format => onChangeFormat(tab.id, format)}
                        />
                      )}
                      <button
                        type="button"
                        aria-label={isLastTab ? 'Remove this plate map' : `Remove ${tab.name}`}
                        className="ml-1 text-muted-foreground hover:text-danger-text"
                        onClick={() => removeTab(tab)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : undefined
                }
              >
                {tab.name}
                {!(tab.format && tab.id === activeId) && (
                  <span className="ml-1.5 text-label-2xs opacity-65">{tab.kind}</span>
                )}
              </Tab>
            </span>
          )
        )}
      </WorkbenchTabStrip>
      <span className="flex flex-none items-center gap-0.5">
        {editLabel && (
          <Tooltip content={`Edit ${editLabel} (Enter)`}>
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label={`Edit ${editLabel}`}
              onClick={onEdit}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </Tooltip>
        )}
        {isPlateTab && (
          <Tooltip
            content={
              card.showsReplicatesAsOne
                ? 'Show replicates as one: on'
                : 'Show replicates as one: off'
            }
          >
            <Button
              variant={card.showsReplicatesAsOne ? 'secondary' : 'ghost'}
              size="sm"
              iconOnly
              aria-label="Show replicates as one"
              aria-pressed={card.showsReplicatesAsOne}
              onClick={onToggleReplicatesAsOne}
            >
              <Combine className="h-4 w-4" />
            </Button>
          </Tooltip>
        )}
        <Tooltip content={isPlateTab ? 'Clear this plate' : 'Clear these'}>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Clear"
            disabled={!canClearTab}
            onClick={onClearTab}
          >
            <Eraser className="h-4 w-4" />
          </Button>
        </Tooltip>
        <Tooltip content="Add or remove labware">
          <Button
            ref={addLabwareRef}
            variant={isPicking ? 'secondary' : 'ghost'}
            size="sm"
            iconOnly
            aria-label="Add labware"
            aria-expanded={isPicking}
            onClick={() => setIsPicking(!isPicking)}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </Tooltip>
        <Tooltip
          content={
            isPlateTab ? 'Duplicate this plate' : 'Duplicate these into a new card beside this one'
          }
        >
          <span className="relative inline-flex">
            <Button
              ref={duplicateRef}
              variant={isDuplicateMenuOpen ? 'secondary' : 'ghost'}
              size="sm"
              iconOnly
              aria-label="Duplicate"
              aria-expanded={isPlateTab ? isDuplicateMenuOpen : undefined}
              onClick={() =>
                isPlateTab ? setIsDuplicateMenuOpen(!isDuplicateMenuOpen) : onDuplicate('card')
              }
            >
              <Copy className="h-4 w-4" />
            </Button>
            <DropdownMenu
              isOpen={isDuplicateMenuOpen}
              onClose={() => setIsDuplicateMenuOpen(false)}
              triggerRef={duplicateRef}
              align="end"
              aria-label="Duplicate this plate"
              className="top-9 w-48 normal-case tracking-normal"
            >
              {(['tab', 'card'] as const).map(place => (
                <MenuItem
                  key={place}
                  label={place === 'tab' ? 'Duplicate as a new tab' : 'Duplicate to a new card'}
                  onClick={() => {
                    setIsDuplicateMenuOpen(false);
                    onDuplicate(place);
                  }}
                />
              ))}
            </DropdownMenu>
          </span>
        </Tooltip>
      </span>
      {isPicking && (
        <WorkbenchLabwarePickerPanel
          card={card}
          anchorRef={addLabwareRef}
          onCountChange={onSetCount}
          onClose={() => setIsPicking(false)}
        />
      )}
    </HeaderStrip>
  );
}

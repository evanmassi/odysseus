import { useState } from 'react';

import { Plus, X } from 'lucide-react';

import { Button, ConsolePanel, Tab } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useFocusReturn } from '../../../hooks/useFocusReturn';
import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { BOARD_MARGIN } from '../../../utils/cards/boardGeometry';
import { focusOnMount } from '../../../utils/dom/focusOnMount';
import { nameKey } from '../../../utils/formulas/boardCalculation';
import { createId } from '../../../utils/ids/createId';

import { capsKeepingGreek } from './capsKeepingGreek';
import { WorkbenchTabStrip } from './WorkbenchTabStrip';

import type { ProtocolPage } from '@odysseus/shared-schemas';

const LABEL_TRACKING = '0.08em';
const FIELD_CHROME_PX = 12;
const CARET_ROOM_PX = 2;

function labelFieldWidth(name: string) {
  const chars = Math.max(1, name.length);
  return `calc(${chars} * (1ch + ${LABEL_TRACKING}) + ${FIELD_CHROME_PX + CARET_ROOM_PX}px)`;
}

function newPageName(pages: readonly ProtocolPage[]): string {
  const taken = new Set(pages.map(page => nameKey(page.name)));
  let number = pages.length + 1;
  while (taken.has(nameKey(`Page ${number}`))) number += 1;
  return `Page ${number}`;
}

export function WorkbenchPageBar() {
  const pages = useWorkbenchStore(state => state.protocol.pages);
  const activePageId = useWorkbenchStore(state => state.activePageId);
  const showPage = useWorkbenchStore(state => state.showPage);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const [renamingPageId, setRenamingPageId] = useState<string>();
  const [draftName, setDraftName] = useState('');
  const [removingPageId, setDeletingPageId] = useState<string>();
  const { returnFocus, returnRef } = useFocusReturn();

  const startRename = (pageId: string, name: string) => {
    setDraftName(name);
    setRenamingPageId(pageId);
  };

  const removingPage = pages.find(page => page.id === removingPageId);
  const removingStepCount = removingPage?.steps.length ?? 0;

  const addPage = () => {
    const page = { id: createId(), name: newPageName(pages), steps: [] };
    updateProtocol(draft => {
      draft.pages.push(page);
    });
    showPage(page.id);
    startRename(page.id, page.name);
  };

  const finishRename = (pageId: string, name: string) => {
    setRenamingPageId(undefined);
    if (!name.trim()) return;
    updateProtocol(draft => {
      const page = draft.pages.find(candidate => candidate.id === pageId);
      if (page) page.name = name.trim();
    });
  };

  const removePage = (pageId: string) => {
    setDeletingPageId(undefined);
    const index = pages.findIndex(page => page.id === pageId);
    const neighbor = pages[index - 1] ?? pages[index + 1];
    updateProtocol(draft => {
      draft.cards = draft.cards.filter(card => card.page !== pageId);
      draft.pages = draft.pages.filter(page => page.id !== pageId);
    });
    if (pageId === activePageId && neighbor) showPage(neighbor.id);
  };

  const requestRemove = (pageId: string) => {
    const page = pages.find(candidate => candidate.id === pageId);
    if (page?.steps.length) setDeletingPageId(pageId);
    else removePage(pageId);
  };

  const canDelete = pages.length > 1;

  return (
    <div style={{ paddingInline: BOARD_MARGIN }}>
      <ConsolePanel className="flex items-stretch">
        <WorkbenchTabStrip
          value={activePageId}
          ids={pages.map(page => page.id)}
          onChange={showPage}
          spacing="snug"
          itemName="page"
        >
          {pages.map(page =>
            page.id === renamingPageId ? (
              <span key={page.id} className="flex items-center px-3 py-2">
                <input
                  ref={focusOnMount}
                  defaultValue={page.name}
                  aria-label="Page name"
                  spellCheck={false}
                  className="inline-edit-field max-w-none type-name text-label-sm text-foreground"
                  style={{ width: labelFieldWidth(draftName) }}
                  onChange={event => setDraftName(event.currentTarget.value)}
                  onFocus={event => event.currentTarget.select()}
                  onBlur={event => finishRename(page.id, event.currentTarget.value)}
                  onKeyDown={event => {
                    if (event.key !== 'Enter' && event.key !== 'Escape') return;
                    // PITFALL: Firefox sends the rest of this key press to the tab that takes focus.
                    event.preventDefault();
                    returnFocus();
                    if (event.key === 'Enter') event.currentTarget.blur();
                    else setRenamingPageId(undefined);
                  }}
                />
              </span>
            ) : (
              <span
                key={page.id}
                data-focus-item
                role="presentation"
                className="group flex"
                onDoubleClick={() => startRename(page.id, page.name)}
                onKeyDown={event => {
                  if (event.key === 'F2') startRename(page.id, page.name);
                }}
              >
                <Tab
                  ref={returnRef}
                  id={page.id}
                  trailing={
                    canDelete && (
                      <button
                        type="button"
                        aria-label={`Remove the ${page.name} page`}
                        className="invisible ml-1 text-muted-foreground hover:text-danger-text group-focus-within:visible group-hover:visible"
                        onClick={() => requestRemove(page.id)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )
                  }
                >
                  <span className="uppercase">
                    {capsKeepingGreek(page.name || 'Untitled page')}
                  </span>
                </Tab>
              </span>
            )
          )}
        </WorkbenchTabStrip>
        <span className="flex flex-none items-center border-l border-line-faint px-1">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5 text-primary" />}
            onClick={addPage}
          >
            Add page
          </Button>
        </span>
        <ConfirmDialog
          isOpen={!!removingPage}
          variant="danger"
          title="Remove page"
          message={`The "${removingPage?.name}" page's ${removingStepCount} ${removingStepCount === 1 ? 'step is' : 'steps are'} permanently removed. Its cards close, and what they show stays in the protocol.`}
          confirmText="Remove"
          onConfirm={() => removingPageId && removePage(removingPageId)}
          onCancel={() => setDeletingPageId(undefined)}
        />
      </ConsolePanel>
    </div>
  );
}

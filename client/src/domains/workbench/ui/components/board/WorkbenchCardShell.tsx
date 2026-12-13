import { memo, useRef, type ComponentType } from 'react';

import { ChevronDown, ChevronRight, X } from 'lucide-react';

import { ConsolePanel, WELL_BASE } from '@shared/ui';

import { useFitCardHeight } from '../../../hooks/useFitCardHeight';
import { CARD_SURFACE_ATTRIBUTE } from '../../../hooks/useShowCard';
import { useUpdateCard } from '../../../hooks/useUpdateCard';
import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { CARD_TYPES, defaultCardTitle } from '../../../utils/cards/cardTypes';
import { renamePlateMap } from '../../../utils/plateMap/plateMapEdits';
import { labwareKinds, labwareTitle } from '../../../utils/plateMap/plateMapTabs';
import { WorkbenchPlateNameField } from '../cards/plateMap/WorkbenchPlateNameField';

import { capsKeepingGreek } from './capsKeepingGreek';
import { CARD_HEADER_BUTTON } from './cardHeaderStyles';
import { CARD_ICONS } from './cardIcons';
import { CARD_HEADER_CONTROLS, CARD_PANELS } from './cardPanels';
import { WorkbenchCardPendingPanel } from './WorkbenchCardPendingPanel';
import { WorkbenchCardUsageTip } from './WorkbenchCardUsageTip';

import type { ProtocolCard } from '@odysseus/shared-schemas';

export const CARD_DRAG_HANDLE = 'workbench-card-handle';
export const CARD_TITLE = 'workbench-card-title';

const TITLE_TEXT = 'type-name text-label-md font-semibold';

interface WorkbenchCardShellProps {
  card: ProtocolCard;
}

export const WorkbenchCardShell = memo(function WorkbenchCardShell({
  card,
}: WorkbenchCardShellProps) {
  const updateCard = useUpdateCard(card);
  const plateMap = useWorkbenchStore(state =>
    card.type === 'plateMap'
      ? state.protocol.plateMaps.find(candidate => candidate.id === card.shows)
      : undefined
  );
  const shownItemTitle = useWorkbenchStore(state =>
    card.type === 'flowCytometryPanel'
      ? state.protocol.flowCytometryPanels.find(candidate => candidate.id === card.shows)?.title
      : card.type === 'note'
        ? state.protocol.notes.find(candidate => candidate.id === card.shows)?.title
        : undefined
  );
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const shellRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useFitCardHeight(card, shellRef, contentRef);
  const cardType = CARD_TYPES[card.type];
  const Icon = CARD_ICONS[card.type];
  const Panel = CARD_PANELS[card.type] as ComponentType<{ card: ProtocolCard }> | undefined;
  const HeaderControls = CARD_HEADER_CONTROLS[card.type] as
    | ComponentType<{ card: ProtocolCard }>
    | undefined;
  const automaticTitle = plateMap ? labwareKinds(plateMap) : cardType.label;
  const shownTitle = plateMap
    ? labwareTitle(plateMap)
    : 'title' in card
      ? card.title
      : (shownItemTitle ?? automaticTitle);
  const hasOwnTitle = shownTitle.trim().toLowerCase() !== automaticTitle.toLowerCase();

  const toggleFold = () =>
    updateCard(draft => {
      if (draft.isCollapsed) {
        draft.isCollapsed = false;
        draft.h = cardType.size[1];
      } else {
        draft.isCollapsed = true;
        draft.h = 1;
      }
    });

  const rename = (typed: string) => {
    const isAutomatic = !typed || typed.toLowerCase() === automaticTitle.toLowerCase();
    const savedTitle = isAutomatic ? defaultCardTitle(card.type) : typed;
    updateProtocol(draft => {
      if (card.type === 'plateMap') {
        renamePlateMap(draft.plateMaps, card.shows, isAutomatic ? '' : typed);
        return;
      }
      if (card.type === 'flowCytometryPanel' || card.type === 'note') {
        const target =
          card.type === 'note'
            ? draft.notes.find(candidate => candidate.id === card.shows)
            : draft.flowCytometryPanels.find(candidate => candidate.id === card.shows);
        if (target) target.title = savedTitle;
        return;
      }
      const target = draft.cards.find(candidate => candidate.id === card.id);
      if (target && 'title' in target) target.title = savedTitle;
    });
  };

  const closeCard = () =>
    updateProtocol(draft => {
      draft.cards = draft.cards.filter(candidate => candidate.id !== card.id);
    });

  return (
    <div ref={shellRef} className="h-full">
      <ConsolePanel
        {...{ [CARD_SURFACE_ATTRIBUTE]: '' }}
        intensity="soft"
        className="flex h-full min-h-0 flex-col overflow-hidden"
      >
        <div
          className={`${CARD_DRAG_HANDLE} flex flex-none cursor-grab items-center gap-2 px-2 py-2`}
        >
          <button
            type="button"
            className={CARD_HEADER_BUTTON}
            onClick={toggleFold}
            aria-label={card.isCollapsed ? 'Expand card' : 'Collapse card'}
          >
            {card.isCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          <Icon aria-hidden className="h-4 w-4 flex-none text-primary" />
          <span className="flex min-w-0 flex-1 items-center gap-6">
            <WorkbenchPlateNameField
              name={shownTitle}
              shown={
                <>
                  {capsKeepingGreek(shownTitle)}
                  {hasOwnTitle && (
                    <span className="ml-2 font-normal text-muted-foreground">{automaticTitle}</span>
                  )}
                </>
              }
              label="Card title"
              className={`${CARD_TITLE} min-w-0 truncate ${TITLE_TEXT} uppercase text-foreground`}
              fieldClassName={`min-w-[min(100%,32ch)] ${TITLE_TEXT}`}
              onRename={rename}
            />
            {cardType.usageTip && (
              <WorkbenchCardUsageTip tip={cardType.usageTip} cardLabel={cardType.label} />
            )}
          </span>
          {HeaderControls && !card.isCollapsed && <HeaderControls card={card} />}
          <button
            type="button"
            className={CARD_HEADER_BUTTON}
            onClick={closeCard}
            aria-label="Close card"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {!card.isCollapsed && (
          <div
            ref={contentRef}
            className={`mx-1.5 mb-1.5 min-h-0 flex-1 overflow-auto ${WELL_BASE}`}
          >
            {Panel ? <Panel card={card} /> : <WorkbenchCardPendingPanel card={card} />}
          </div>
        )}
      </ConsolePanel>
    </div>
  );
});

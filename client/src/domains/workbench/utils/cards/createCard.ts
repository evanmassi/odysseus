import { createId } from '../ids/createId';

import { CARD_TYPES, defaultCardTitle } from './cardTypes';

import type {
  FlowCytometryPanelCard,
  NoteCard,
  PlateMapCard,
  Protocol,
  ProtocolCard,
  ProtocolCardType,
} from '@odysseus/shared-schemas';

interface Placement {
  page: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

type ShowingCard = PlateMapCard | FlowCytometryPanelCard | NoteCard;

type TitledCardType = Exclude<ProtocolCardType, ShowingCard['type']>;

export type CardTarget = { type: TitledCardType } | { type: ShowingCard['type']; shows: string };

export function createCard<Type extends TitledCardType>(
  type: Type,
  placement: Placement
): ProtocolCard {
  const cardType = CARD_TYPES[type];
  return {
    id: createId(),
    type,
    title: defaultCardTitle(type),
    isCollapsed: false,
    ...placement,
    ...cardType.createContent(),
  } as ProtocolCard;
}

const pageBottom = (draft: Pick<Protocol, 'cards'>, pageId: string): number =>
  Math.max(0, ...draft.cards.filter(card => card.page === pageId).map(card => card.y + card.h));

export const cardsShowing = (cards: readonly ProtocolCard[], shownId: string): ShowingCard[] =>
  cards.filter((card): card is ShowingCard => 'shows' in card && card.shows === shownId);

export function shownItemTitle(
  { flowCytometryPanels, notes }: Pick<Protocol, 'flowCytometryPanels' | 'notes'>,
  card: ProtocolCard
): string | undefined {
  if (card.type === 'flowCytometryPanel')
    return flowCytometryPanels.find(panel => panel.id === card.shows)?.title;
  return card.type === 'note' ? notes.find(note => note.id === card.shows)?.title : undefined;
}

export function closeCardsShowing(draft: Pick<Protocol, 'cards'>, shownId: string): void {
  draft.cards = draft.cards.filter(card => !('shows' in card) || card.shows !== shownId);
}

const showsTarget = (card: ProtocolCard, target: CardTarget, pageId: string) =>
  card.type === target.type &&
  (!('shows' in target) || ('shows' in card && card.shows === target.shows)) &&
  (card.type !== 'procedure' || card.page === pageId);

export function cardShowing(
  protocol: Pick<Protocol, 'cards'>,
  target: CardTarget,
  pageId: string
): ProtocolCard | undefined {
  const showing = protocol.cards.filter(card => showsTarget(card, target, pageId));
  return showing.find(card => card.page === pageId) ?? showing[0];
}

export function showPlateMap(
  draft: Pick<Protocol, 'cards'>,
  plateMapId: string,
  placement: Placement,
  side: PlateMapCard['side']
): PlateMapCard {
  const card: PlateMapCard = {
    id: createId(),
    type: 'plateMap',
    isCollapsed: false,
    ...placement,
    ...CARD_TYPES.plateMap.createContent(),
    shows: plateMapId,
    side,
  };
  draft.cards.push(card);
  return card;
}

function showInNewCard(
  draft: Pick<Protocol, 'cards'>,
  type: Exclude<ShowingCard['type'], 'plateMap'>,
  shownId: string,
  placement: Placement
): FlowCytometryPanelCard | NoteCard {
  const card: FlowCytometryPanelCard | NoteCard = {
    id: createId(),
    type,
    isCollapsed: false,
    ...placement,
    shows: shownId,
  };
  draft.cards.push(card);
  return card;
}

export function openCard(
  draft: Pick<Protocol, 'cards'>,
  target: CardTarget,
  pageId: string
): ProtocolCard {
  const [w, h] = CARD_TYPES[target.type].size;
  const placement = { page: pageId, x: 0, y: pageBottom(draft, pageId), w, h };
  if (!('shows' in target)) {
    const card = createCard(target.type, placement);
    draft.cards.push(card);
    return card;
  }
  const shownWidth = cardsShowing(draft.cards, target.shows)[0]?.w ?? w;
  const shownPlacement = { ...placement, w: shownWidth };
  return target.type === 'plateMap'
    ? showPlateMap(draft, target.shows, shownPlacement, 'assay')
    : showInNewCard(draft, target.type, target.shows, shownPlacement);
}

export function firstCardOrNew(
  draft: Pick<Protocol, 'cards'>,
  type: TitledCardType,
  pageId: string
): void {
  const target = { type };
  if (!cardShowing(draft, target, pageId)) openCard(draft, target, pageId);
}

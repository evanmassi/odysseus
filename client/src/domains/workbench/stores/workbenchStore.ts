import { produce } from 'immer';
import { create } from 'zustand';

import { completeOwnTops, matchSeriesToValues } from '../utils/dilutions/seriesMatching';
import { calculateBoard, type SolvedBoard } from '../utils/formulas/boardCalculation';
import { collectBoardNames } from '../utils/formulas/boardNames';
import { linkReferences } from '../utils/formulas/referenceLinks';
import { countBareNumbersAsCells } from '../utils/materials/cellUnits';
import {
  forgetSeriesOfEmptiedWells,
  forgetStainsOfEmptiedWells,
  forgetUnusedControls,
  removeValuesTwinnedByPlate,
} from '../utils/plateMap/plateEditEffects';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';

import type { Protocol } from '@odysseus/shared-schemas';

const LINK_PASSES = 3;
const MOST_UNDO_STEPS = 100;
const SAME_STEP_WITHIN_MS = 1000;

interface Snapshot {
  protocol: Protocol;
  knownNames: ReadonlyMap<string, string>;
  revision: number;
}

interface WorkbenchState {
  protocol: Protocol;
  board: SolvedBoard;
  knownNames: ReadonlyMap<string, string>;
  activePageId: string;
  fileName: string;
  revision: number;
  newestRevision: number;
  openedRevision: number;
  savedRevision: number;
  past: readonly Snapshot[];
  future: readonly Snapshot[];
  openProtocol: (protocol: Protocol, fileName: string, isSaved?: boolean) => void;
  updateProtocol: (recipe: (draft: Protocol) => void) => void;
  fitCardHeight: (cardId: string, height: number) => void;
  showPage: (pageId: string) => void;
  markSaved: (fileName: string) => void;
  resetStore: () => void;
  endUndoStep: () => void;
  undo: () => void;
  redo: () => void;
}

let lastBoard: { inputs: string; board: SolvedBoard } | undefined;
let lastEditAt = 0;

function haveSamePlateMaps(before: Protocol, after: Protocol): boolean {
  const [was, now] = [before.plateMaps, after.plateMaps];
  return was.length === now.length && was.every((plateMap, index) => plateMap === now[index]);
}

function calculate(protocol: Protocol): SolvedBoard {
  const names = collectBoardNames(protocol);
  const inputs = JSON.stringify(names);
  if (lastBoard?.inputs !== inputs) lastBoard = { inputs, board: calculateBoard(names) };
  return lastBoard.board;
}

const namesById = (board: SolvedBoard, known: ReadonlyMap<string, string> = new Map()) => {
  const names = new Map(known);
  for (const entry of board.names.values()) names.set(entry.id, entry.name);
  return names;
};

function reconcile(
  protocol: Protocol,
  before: Protocol,
  previousNames: ReadonlyMap<string, string>
) {
  let next = protocol;
  let board = calculate(next);
  for (let pass = 0; pass < LINK_PASSES; pass++) {
    const linked = produce(next, draft => {
      linkReferences(draft, board);
      countBareNumbersAsCells(draft, before);
      matchSeriesToValues(draft, before, board);
    });
    if (linked === next) break;
    next = linked;
    board = calculate(next);
  }
  return { protocol: next, board, knownNames: namesById(board, previousNames) };
}

const freshDocument = (protocol: Protocol) => ({
  ...reconcile(protocol, protocol, new Map()),
  activePageId: protocol.pages[0].id,
});

const unopenedWorkbench = () => ({
  ...freshDocument(blankProtocol()),
  fileName: '',
  revision: 0,
  newestRevision: 0,
  openedRevision: 0,
  savedRevision: 0,
  past: [],
  future: [],
});

const snapshotOf = (state: WorkbenchState): Snapshot => ({
  protocol: state.protocol,
  knownNames: state.knownNames,
  revision: state.revision,
});

function restored(snapshot: Snapshot, state: WorkbenchState) {
  const pageStillExists = snapshot.protocol.pages.some(page => page.id === state.activePageId);
  return {
    protocol: snapshot.protocol,
    knownNames: snapshot.knownNames,
    board: calculate(snapshot.protocol),
    revision: snapshot.revision,
    activePageId: pageStillExists ? state.activePageId : snapshot.protocol.pages[0].id,
  };
}

export const useWorkbenchStore = create<WorkbenchState>(set => ({
  ...unopenedWorkbench(),

  openProtocol: (protocol, fileName, isSaved = true) =>
    set(state => {
      lastEditAt = 0;
      const revision = state.newestRevision + 1;
      return {
        ...freshDocument(protocol),
        fileName,
        revision,
        newestRevision: revision,
        openedRevision: revision,
        savedRevision: isSaved ? revision : state.savedRevision,
        past: [],
        future: [],
      };
    }),

  updateProtocol: recipe =>
    set(state => {
      const typed = produce(state.protocol, recipe);
      if (typed === state.protocol) return {};
      const edited = produce(typed, draft => completeOwnTops(draft, state.protocol, state.board));
      const changed = haveSamePlateMaps(state.protocol, edited)
        ? edited
        : produce(edited, draft => {
            removeValuesTwinnedByPlate(draft, state.knownNames);
            forgetStainsOfEmptiedWells(draft, state.protocol);
            forgetSeriesOfEmptiedWells(draft, state.protocol);
            forgetUnusedControls(draft);
          });
      const reconciled = reconcile(changed, state.protocol, state.knownNames);
      const now = Date.now();
      const isSameStep = now - lastEditAt < SAME_STEP_WITHIN_MS && state.past.length > 0;
      lastEditAt = now;
      const revision = state.newestRevision + 1;
      const pageStillExists = reconciled.protocol.pages.some(
        page => page.id === state.activePageId
      );
      return {
        ...reconciled,
        activePageId: pageStillExists ? state.activePageId : reconciled.protocol.pages[0].id,
        revision,
        newestRevision: revision,
        past: isSameStep ? state.past : [...state.past, snapshotOf(state)].slice(-MOST_UNDO_STEPS),
        future: [],
      };
    }),

  fitCardHeight: (cardId, height) =>
    set(state => ({
      protocol: produce(state.protocol, draft => {
        const card = draft.cards.find(candidate => candidate.id === cardId);
        if (card) card.h = height;
      }),
    })),

  showPage: pageId => set({ activePageId: pageId }),

  markSaved: fileName =>
    set(state => {
      lastEditAt = 0;
      return { fileName, savedRevision: state.revision };
    }),

  resetStore: () => {
    lastEditAt = 0;
    set(unopenedWorkbench());
  },

  endUndoStep: () => {
    lastEditAt = 0;
  },

  undo: () =>
    set(state => {
      const previous = state.past.at(-1);
      if (!previous) return {};
      lastEditAt = 0;
      return {
        ...restored(previous, state),
        past: state.past.slice(0, -1),
        future: [snapshotOf(state), ...state.future],
      };
    }),

  redo: () =>
    set(state => {
      const [next, ...later] = state.future;
      if (!next) return {};
      lastEditAt = 0;
      return {
        ...restored(next, state),
        past: [...state.past, snapshotOf(state)],
        future: later,
      };
    }),
}));

export function whileProtocolStaysOpen(save: () => void): () => void {
  const { openedRevision } = useWorkbenchStore.getState();
  return () => {
    // PITFALL: opening a file swaps the protocol before the board closes its boxes, and another version of the file shares its ids.
    if (useWorkbenchStore.getState().openedRevision === openedRevision) save();
  };
}

export const selectIsDirty = (state: WorkbenchState): boolean =>
  state.revision !== state.savedRevision;

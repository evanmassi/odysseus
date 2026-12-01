import { useMemo, useRef, useState } from 'react';

import { produce } from 'immer';

import { useReferenceMatches } from '../../../../hooks/useReferenceMatches';
import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { keepFluorsUsedBy } from '../../../../utils/fluors/fileFluors';
import {
  guessMaterial,
  type MaterialGuess,
  type MaterialKnowledge,
} from '../../../../utils/materials/materialGuesser';
import {
  applyMaterialType,
  findAlreadyListed,
  materialFromGuess,
} from '../../../../utils/materials/materialItems';
import { addUsualParts, isKit } from '../../../../utils/materials/materialKits';
import {
  commitReviewRows,
  hasMultipleLines,
  pastedReviewRows,
  reviewRow,
  type MaterialReviewRow,
} from '../../../../utils/materials/materialReview';
import { knownNameSuggestions } from '../../../../utils/materials/materialSuggestions';
import { kitPartLabel, usualPartsOf } from '../../../../utils/materials/usualKitParts';

import type { MaterialTypeSelection } from './materialSelectOptions';
import type { MaterialItem } from '@odysseus/shared-schemas';

export interface PasteReview {
  source: string;
  rows: MaterialReviewRow[];
}

export interface MaterialPreview {
  guess: MaterialGuess;
  item: MaterialItem;
  alreadyListed: MaterialItem | undefined;
}

const PASTE_SOURCE = 'the paste';
const SET_BY_YOU = 'set by you';

export function useMaterialAdding(
  known: MaterialKnowledge,
  onAdded: (freshIds: readonly string[]) => void
) {
  const keptBoth = useWorkbenchStore(state => state.protocol.keptBoth);
  const items = useWorkbenchStore(state => state.protocol.materials.items);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const memory = useMaterialMemoryStore(state => state.memory);
  const rememberKind = useMaterialMemoryStore(state => state.rememberKind);
  const [text, setText] = useState('');
  const [typedBeforePick, setTypedBeforePick] = useState<string>();
  const [chosenKind, setChosenKind] = useState<MaterialTypeSelection>();
  const [pendingAlreadyListed, setPendingAlreadyListed] = useState<MaterialReviewRow>();
  const [paste, setPaste] = useState<PasteReview>();
  const inputRef = useRef<HTMLInputElement>(null);

  const handGuess = useMemo(
    () => (text.trim() ? guessMaterial(text, known) : undefined),
    [text, known]
  );
  const referenceMatches = useReferenceMatches(handGuess ? [text, handGuess.name] : []);

  const preview = useMemo((): MaterialPreview | undefined => {
    if (!text.trim()) return undefined;
    const guessed = guessMaterial(text, { ...known, referenceMatches });
    const guess = chosenKind ? { ...guessed, ...chosenKind, why: SET_BY_YOU } : guessed;
    const item = materialFromGuess(guess, memory);
    return { guess, item, alreadyListed: findAlreadyListed(items, item, keptBoth) };
  }, [text, chosenKind, known, referenceMatches, memory, items, keptBoth]);

  const nameSuggestions = useMemo(
    () =>
      paste !== undefined || hasMultipleLines(text)
        ? []
        : knownNameSuggestions(typedBeforePick ?? text, [...(known.yourNames?.values() ?? [])]),
    [text, typedBeforePick, paste, known]
  );

  const changeText = (value: string) => {
    setText(value);
    setTypedBeforePick(undefined);
    setPendingAlreadyListed(undefined);
    if (!value.trim()) setChosenKind(undefined);
  };

  const finishAdding = (freshIds: readonly string[]) => {
    changeText('');
    onAdded(freshIds);
    inputRef.current?.focus();
  };

  const commit = (rows: readonly MaterialReviewRow[]) => {
    let freshIds: string[] = [];
    updateProtocol(draft => {
      const committedIds = commitReviewRows(draft, rows);
      const partIds = committedIds.flatMap(id => {
        const kit = draft.materials.items.find(item => item.id === id);
        const hasParts = draft.materials.items.some(item => item.kitId === id);
        return kit && isKit(kit) && !hasParts
          ? addUsualParts(draft, id, kitPartLabel(kit), usualPartsOf(kit, memory, known))
          : [];
      });
      freshIds = [...committedIds, ...partIds];
      keepFluorsUsedBy(
        draft,
        rows.map(row => row.item),
        known.fluors
      );
    });
    finishAdding(freshIds);
  };

  const pickName = (name: string) => {
    changeText(name);
    setTypedBeforePick(typedBeforePick ?? text);
    inputRef.current?.focus();
  };

  const chooseKind = (kind: MaterialTypeSelection) => {
    setChosenKind(kind);
    inputRef.current?.focus();
  };

  const clear = () => changeText('');

  const submit = () => {
    if (!preview) return;
    const row = reviewRow(items, keptBoth, preview.item, '');
    if (chosenKind) rememberKind(row.item.name, row.item.group, row.item.type);
    if (preview.alreadyListed?.isSetAside) {
      const { id } = preview.alreadyListed;
      updateProtocol(draft => {
        const setAsideItem = draft.materials.items.find(item => item.id === id);
        if (setAsideItem) setAsideItem.isSetAside = false;
      });
      finishAdding([id]);
      return;
    }
    if (row.alreadyListedId) setPendingAlreadyListed(row);
    else commit([row]);
  };

  const resolveAlreadyListed = (isKeptBoth: boolean) => {
    if (pendingAlreadyListed) commit([{ ...pendingAlreadyListed, isKeptBoth }]);
  };

  const pasteText = (pasted: string): boolean => {
    if (!hasMultipleLines(pasted)) return false;
    const rows = pastedReviewRows(pasted, items, keptBoth, known, memory);
    if (rows.length) setPaste({ source: PASTE_SOURCE, rows });
    return true;
  };

  const updatePasteRows = (recipe: (rows: MaterialReviewRow[]) => MaterialReviewRow[]) =>
    setPaste(current => {
      if (!current) return current;
      const rows = recipe(current.rows);
      return rows.length ? { ...current, rows } : undefined;
    });

  const setPasteRowKind = (index: number, { group, type }: MaterialTypeSelection) =>
    updatePasteRows(rows =>
      rows.map((row, at) =>
        at === index
          ? {
              ...row,
              item: produce(row.item, draft => applyMaterialType(draft, group, type, memory)),
              why: SET_BY_YOU,
              isCorrected: true,
            }
          : row
      )
    );

  const togglePasteKeep = (index: number) =>
    updatePasteRows(rows =>
      rows.map((row, at) => (at === index ? { ...row, isKeptBoth: !row.isKeptBoth } : row))
    );

  const removePasteRow = (index: number) =>
    updatePasteRows(rows => rows.filter((_, at) => at !== index));

  const addPasted = () => {
    if (!paste) return;
    for (const { item, isCorrected } of paste.rows) {
      if (isCorrected) rememberKind(item.name, item.group, item.type);
    }
    setPaste(undefined);
    commit(paste.rows);
  };

  return {
    text,
    preview,
    nameSuggestions,
    pendingAlreadyListed,
    paste,
    inputRef,
    changeText,
    pickName,
    chooseKind,
    clear,
    submit,
    resolveAlreadyListed,
    pasteText,
    setPasteRowKind,
    togglePasteKeep,
    removePasteRow,
    addPasted,
    cancelPaste: () => setPaste(undefined),
  };
}

export type MaterialAdding = ReturnType<typeof useMaterialAdding>;

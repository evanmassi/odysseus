import { useMemo, useRef, useState } from 'react';

import { useReferenceMatches } from '../../../../hooks/useReferenceMatches';
import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { keepFluorsUsedBy } from '../../../../utils/fluors/fileFluors';
import {
  guessMaterial,
  type MaterialGuess,
  type MaterialKnowledge,
} from '../../../../utils/materials/materialGuesser';
import { findAlreadyListed, materialFromGuess } from '../../../../utils/materials/materialItems';
import { addUsualParts, isKit } from '../../../../utils/materials/materialKits';
import {
  SET_BY_YOU,
  commitReviewRows,
  hasMultipleLines,
  pastedLines,
  pastedLookupNames,
  pastedReviewRows,
  reviewRow,
  type MaterialReviewRow,
  type PastedLine,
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

interface PastedList {
  source: string;
  lines: PastedLine[];
}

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
  const [pasted, setPasted] = useState<PastedList>();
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

  const pasteLookupNames = useMemo(
    () => (pasted ? pastedLookupNames(pasted.lines, known) : []),
    [pasted, known]
  );
  const pasteMatches = useReferenceMatches(pasteLookupNames);
  const paste = useMemo(
    (): PasteReview | undefined =>
      pasted && {
        source: pasted.source,
        rows: pastedReviewRows(
          pasted.lines,
          items,
          keptBoth,
          { ...known, referenceMatches: pasteMatches },
          memory
        ),
      },
    [pasted, items, keptBoth, known, pasteMatches, memory]
  );

  const nameSuggestions = useMemo(
    () =>
      pasted !== undefined || hasMultipleLines(text)
        ? []
        : knownNameSuggestions(typedBeforePick ?? text, [...(known.yourNames?.values() ?? [])]),
    [text, typedBeforePick, pasted, known]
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

  const pasteText = (clipboard: string): boolean => {
    if (!hasMultipleLines(clipboard)) return false;
    const lines = pastedLines(clipboard);
    if (lines.length) setPasted({ source: PASTE_SOURCE, lines });
    return true;
  };

  const updatePasteLines = (recipe: (lines: PastedLine[]) => PastedLine[]) =>
    setPasted(current => {
      if (!current) return current;
      const lines = recipe(current.lines);
      return lines.length ? { ...current, lines } : undefined;
    });

  const setPasteRowKind = (index: number, { group, type }: MaterialTypeSelection) =>
    updatePasteLines(lines =>
      lines.map((line, at) => (at === index ? { ...line, chosenKind: { group, type } } : line))
    );

  const togglePasteKeep = (index: number) =>
    updatePasteLines(lines =>
      lines.map((line, at) => (at === index ? { ...line, isKeptBoth: !line.isKeptBoth } : line))
    );

  const removePasteRow = (index: number) =>
    updatePasteLines(lines => lines.filter((_, at) => at !== index));

  const addPasted = () => {
    if (!paste) return;
    for (const { item, isCorrected } of paste.rows) {
      if (isCorrected) rememberKind(item.name, item.group, item.type);
    }
    setPasted(undefined);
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
    cancelPaste: () => setPasted(undefined),
  };
}

export type MaterialAdding = ReturnType<typeof useMaterialAdding>;

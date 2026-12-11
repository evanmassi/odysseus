import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { createId } from '../ids/createId';

import { guessMaterial, type MaterialKnowledge } from './materialGuesser';
import { findAlreadyListed, materialFromGuess, mergeMaterialInto } from './materialItems';
import { unfoldGroup } from './materialLookup';
import { splitPastedMaterials, type PastedMaterialRow } from './pastedMaterials';

import type { LabMemory, MaterialItem, Protocol } from '@odysseus/shared-schemas';

export interface PastedLine {
  id: string;
  row: PastedMaterialRow;
  chosenKind?: Pick<MaterialItem, 'group' | 'type'>;
  isKeptBoth: boolean;
}

export interface MaterialReviewRow {
  item: MaterialItem;
  why: string;
  alreadyListedId?: string;
  isKeptBoth: boolean;
  isCorrected: boolean;
}

export const reviewRow = (
  items: readonly MaterialItem[],
  keptBoth: readonly string[],
  item: MaterialItem,
  why: string
): MaterialReviewRow => ({
  item,
  why,
  alreadyListedId: findAlreadyListed(items, item, keptBoth)?.id,
  isKeptBoth: false,
  isCorrected: false,
});

export const hasMultipleLines = (text: string): boolean => /\n/.test(text.trim());

export const pastedLines = (text: string): PastedLine[] =>
  splitPastedMaterials(text).map(row => ({ id: createId(), row, isKeptBoth: false }));

export const pastedLookupNames = (
  lines: readonly PastedLine[],
  known: MaterialKnowledge
): string[] =>
  lines.flatMap(({ row }) => [row.text, guessMaterial(row.text, known, row.context).name]);

export function pastedReviewRows(
  lines: readonly PastedLine[],
  items: readonly MaterialItem[],
  keptBoth: readonly string[],
  known: MaterialKnowledge,
  memory: LabMemory
): MaterialReviewRow[] {
  const rows: MaterialReviewRow[] = [];
  for (const { id, row, chosenKind, isKeptBoth } of lines) {
    const guess = guessMaterial(row.text, known, { ...row.context, chosenKind });
    const item = { ...materialFromGuess(guess, memory), id };
    const listedSoFar = [...items, ...rows.map(earlier => earlier.item)];
    rows.push({
      item,
      why: guess.why,
      alreadyListedId: findAlreadyListed(listedSoFar, item, keptBoth)?.id,
      isKeptBoth,
      isCorrected: !!chosenKind,
    });
  }
  return rows;
}

export const materialCount = (count: number): string =>
  `${count} material${count === 1 ? '' : 's'}`;

export function reviewActionLabel(rows: readonly MaterialReviewRow[]): string {
  const added = rows.filter(row => !row.alreadyListedId || row.isKeptBoth).length;
  const merged = rows.length - added;
  const action = [added ? `Add ${materialCount(added)}` : '', merged ? `merge ${merged}` : '']
    .filter(Boolean)
    .join(', ');
  return `${action.charAt(0).toUpperCase()}${action.slice(1)}`;
}

export function commitReviewRows(protocol: Protocol, rows: readonly MaterialReviewRow[]): string[] {
  const { items } = protocol.materials;
  const freshIds = new Set<string>();
  for (const { item, alreadyListedId, isKeptBoth } of rows) {
    const alreadyListed = items.find(candidate => candidate.id === alreadyListedId);
    if (alreadyListed && !isKeptBoth) {
      mergeMaterialInto(alreadyListed, item);
      freshIds.add(alreadyListed.id);
      continue;
    }
    if (alreadyListed) protocol.keptBoth.push(normalizeMaterialKey(item.name));
    items.push(item);
    freshIds.add(item.id);
    unfoldGroup(protocol, item.group);
  }
  return [...freshIds];
}

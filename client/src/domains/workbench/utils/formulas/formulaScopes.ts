import { withGreekLetters } from '@odysseus/shared-schemas';

import {
  CELLS_PER_WELL,
  EXTRA,
  LIVE_CELL_CONCENTRATION,
  MASS_PER_WELL,
  TOTAL_NEEDED,
  TOTAL_VOLUME_NEEDED,
  VOLUME_PER_WELL,
  WELLS,
  WELLS_USED,
  type Term,
} from '../terms/termList';
import { findTerm, findTermOn, sampleNounsOf } from '../terms/termLookup';
import { GENERAL, joinValueName, upperLead } from '../values/valueNames';

import { findReferenced, nameKey, type SolvedBoard } from './boardCalculation';
import {
  FORMULA_FUNCTIONS,
  formulaNameSpans,
  withTimesSigns,
  type FormulaFunction,
} from './formulaParser';
import { matchesWordStarts, matchesWordStartsInOrder } from './nameMatching';
import {
  referenceParts,
  referenceText,
  shownReferences,
  type NameReference,
} from './nameReferences';

import type { MaterialItem } from '@odysseus/shared-schemas';

export interface CalculationSuggestion {
  label: string;
  name: string;
  formula: string;
}

export interface FormulaCompletion {
  name: string;
  label: string;
  isLocal: boolean;
  isFunction: boolean;
  start: number;
  end: number;
}

export const FORMULA_FUNCTION_HINTS: Readonly<Record<FormulaFunction, string>> = {
  'round up': 'up to a whole number, or to an amount: round up(Total needed, 5 mL)',
  'round down': 'down to a whole number, or to an amount',
  round: 'to the nearest whole number, or amount',
  'at least': 'never below a minimum: at least(Total needed, 100 µL)',
};

const COMPLETION_LIMIT = 8;
const FORMULA_WORD = /[^+\-*/×÷−()=,]*$/;
const WORD_START = /(?<=^|[\s+\-*/×÷−()=,])\S/g;

const ownerPrefix = (material: MaterialItem | undefined) =>
  material ? `${nameKey(material.name)} ` : '';

export function calculationMaterial(
  name: string,
  materials: readonly MaterialItem[]
): MaterialItem | undefined {
  const key = nameKey(name);
  return materials
    .filter(item => key.startsWith(ownerPrefix(item)))
    .sort((a, b) => b.name.trim().length - a.name.trim().length)[0];
}

export const nameWithin = (name: string, material: MaterialItem | undefined): string =>
  nameWithinOwner(name, material?.name ?? '');

export function nameWithinOwner(name: string, owner: string): string {
  const prefix = owner.trim() ? `${nameKey(owner)} ` : '';
  const trimmed = name.trim();
  if (!prefix || !trimmed.toLowerCase().startsWith(prefix)) return trimmed;
  const rest = trimmed.slice(prefix.length);
  return upperLead(rest);
}

function scopedNames(board: SolvedBoard, material: MaterialItem | undefined) {
  const prefix = ownerPrefix(material);
  const full = [...board.names.values()].map(entry => entry.name);
  const short = new Map(
    prefix
      ? full
          .filter(
            name =>
              name.toLowerCase().startsWith(prefix) &&
              !board.names.has(name.slice(prefix.length).toLowerCase())
          )
          .map(name => [name, nameWithin(name, material)])
      : []
  );
  return { full, short };
}

export interface FormulaTextPart {
  text: string;
  isName: boolean;
}

function splitNames(text: string, names: readonly string[]): FormulaTextPart[] {
  const parts: FormulaTextPart[] = [];
  let consumed = 0;
  for (const { start, end } of formulaNameSpans(text, names)) {
    if (start > consumed) parts.push({ text: text.slice(consumed, start), isName: false });
    parts.push({ text: text.slice(start, end), isName: true });
    consumed = end;
  }
  if (consumed < text.length) parts.push({ text: text.slice(consumed), isName: false });
  return parts;
}

export function linkedReference(board: SolvedBoard, reference: NameReference): NameReference {
  const entry = findReferenced(board, reference);
  if (!entry) return reference;
  return { name: entry.name.trim() ? entry.name : reference.name, id: entry.id };
}

export function linkNames(
  text: string,
  board: SolvedBoard,
  kept: readonly NameReference[] = []
): string {
  const keptByKey = new Map(kept.map(reference => [nameKey(reference.name), reference]));
  const names = [...board.names.keys(), ...keptByKey.keys()];
  return referenceParts(text)
    .map(part => {
      if (part.kind === 'reference') return referenceText(linkedReference(board, part));
      return splitNames(part.text, names)
        .map(piece => {
          if (!piece.isName) return piece.text;
          const key = nameKey(piece.text);
          return referenceText(keptByKey.get(key) ?? linkedReference(board, { name: key }));
        })
        .join('');
    })
    .join('');
}

const swapNames = (text: string, replacements: ReadonlyMap<string, string>): string =>
  splitNames(text, [...replacements.keys()])
    .map(part => (part.isName ? replacements.get(part.text.toLowerCase()) : part.text))
    .join('');

export function formulaTextParts(
  text: string,
  board: SolvedBoard,
  material: MaterialItem | undefined
): FormulaTextPart[] {
  const { full, short } = scopedNames(board, material);
  return splitNames(
    text,
    [...full, ...short.values()].map(name => name.toLowerCase())
  );
}

export function namesWithin(
  expr: string,
  board: SolvedBoard,
  material: MaterialItem | undefined
): string {
  const { full, short } = scopedNames(board, material);
  return swapNames(
    shownReferences(expr),
    new Map(full.map(name => [name.toLowerCase(), short.get(name) ?? name]))
  );
}

export function namesInFull(
  text: string,
  board: SolvedBoard,
  material: MaterialItem | undefined,
  saved = ''
): string {
  const { full, short } = scopedNames(board, material);
  const kept = referenceParts(saved).flatMap(part => (part.kind === 'reference' ? [part] : []));
  const fullText = swapNames(
    text,
    new Map([
      ...full.map((name): [string, string] => [name.toLowerCase(), name]),
      ...[...short].map(([name, within]): [string, string] => [within.toLowerCase(), name]),
      ...kept.map(({ name }): [string, string] => [name.toLowerCase(), name]),
    ])
  );
  return linkNames(fullText, board, kept);
}

export function withTypedSigns(
  text: string,
  board: SolvedBoard,
  material: MaterialItem | undefined
): string {
  const { full, short } = scopedNames(board, material);
  return withTimesSigns(withGreekLetters(text), [...full, ...short.values()]);
}

export function uniqueName(board: SolvedBoard, base: string): string {
  let name = base;
  for (let suffix = 2; board.names.has(nameKey(name)); suffix++) name = `${base} ${suffix}`;
  return name;
}

export function calculationSuggestions(
  board: SolvedBoard,
  material: MaterialItem | undefined
): CalculationSuggestion[] {
  if (!material) return [];
  const has = (name: string) => board.names.has(nameKey(name));
  const own = (label: string) => joinValueName(material.name.trim(), label);
  const owner = material.id;
  const find = (term: Term, owners: readonly string[]) => findTerm(board.kinds, term, owners)?.name;
  const needed = find(TOTAL_NEEDED, [owner]);
  const extra = find(EXTRA, [owner, GENERAL]);
  const nouns = sampleNounsOf(board.kinds, [owner]);
  const isSplit = nouns.length > 1;
  const placements = (isSplit ? nouns : [nouns[0]]).map(noun => {
    const inIt = (term: Term) =>
      (noun && isSplit
        ? findTermOn(board.kinds, term, [owner], noun)
        : findTerm(board.kinds, term, [owner], noun)
      )?.name;
    const cells = inIt(CELLS_PER_WELL);
    const volume = inIt(VOLUME_PER_WELL);
    return {
      wells: inIt(WELLS) ?? (isSplit ? undefined : find(WELLS_USED, [GENERAL])),
      cells,
      volume,
      amount: cells ?? inIt(MASS_PER_WELL) ?? volume,
    };
  });
  const summed = (terms: string[]) => {
    const sum = terms.join(' + ');
    if (!extra) return sum;
    return `${isSplit ? `(${sum})` : sum} × (1 + ${extra})`;
  };
  const hasCells = placements.every(placement => placement.cells);
  const liveConcentration = find(LIVE_CELL_CONCENTRATION, [owner]);
  const recipes = [
    {
      label: TOTAL_NEEDED.word,
      name: own(TOTAL_NEEDED.word),
      isReady: placements.every(({ amount, wells }) => amount && wells) && !needed,
      formula: summed(placements.map(({ amount, wells }) => `${amount} × ${wells}`)),
    },
    {
      label: 'To take',
      name: own('To take'),
      isReady: hasCells && !!needed && !!liveConcentration,
      formula: `${needed} ÷ ${liveConcentration}`,
    },
    {
      label: TOTAL_VOLUME_NEEDED.word,
      name: own(TOTAL_VOLUME_NEEDED.word),
      isReady:
        hasCells &&
        placements.every(({ volume, wells }) => volume && wells) &&
        !find(TOTAL_VOLUME_NEEDED, [owner]),
      formula: summed(placements.map(({ volume, wells }) => `${wells} × ${volume}`)),
    },
  ];
  return recipes
    .filter(recipe => recipe.isReady && !has(recipe.name))
    .map(({ label, name, formula }) => ({ label, name, formula }));
}

export function formulaCompletions(
  board: SolvedBoard,
  material: MaterialItem | undefined,
  before: string,
  ownName: string
): FormulaCompletion[] {
  const typed = (FORMULA_WORD.exec(before)?.[0] ?? '').trimStart();
  if (!/[a-z]/i.test(typed)) return [];
  const typedAt = before.length - typed.length;
  const earlierStarts = [...before.slice(0, typedAt).matchAll(WORD_START)].map(
    ({ index }) => index
  );
  const startOf = (name: string) =>
    earlierStarts.find(start => matchesWordStartsInOrder(name, before.slice(start))) ?? typedAt;
  const { short } = scopedNames(board, material);
  const names = [...board.names.values()]
    .filter(entry => entry.kind !== 'item' && nameKey(entry.name) !== nameKey(ownName))
    .map(entry => ({
      name: entry.name,
      label: short.get(entry.name) ?? entry.name,
      isLocal: short.has(entry.name),
      isFunction: false,
    }));
  const functions = FORMULA_FUNCTIONS.map(name => ({
    name,
    label: name,
    isLocal: false,
    isFunction: true,
  }));
  const [firstWord] = typed.toLowerCase().split(/\s+/);
  const startsWithFirst = (option: FormulaCompletion) =>
    +option.label.toLowerCase().startsWith(firstWord);
  return [...names, ...functions]
    .filter(option => matchesWordStarts(option.name, typed))
    .map(option => ({ ...option, start: startOf(option.name), end: before.length }))
    .filter(
      ({ label, start }) => label.toLowerCase() !== before.slice(start).trimEnd().toLowerCase()
    )
    .sort(
      (a, b) =>
        a.start - b.start || +b.isLocal - +a.isLocal || startsWithFirst(b) - startsWithFirst(a)
    )
    .slice(0, COMPLETION_LIMIT);
}

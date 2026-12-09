import {
  amountLinePrefix,
  isFilledEntry,
  lineValueKey,
  lineValueOf,
  moveValueKeys,
  normalizeMaterialKey,
  plateValueKey,
  type MaterialLink,
  type SampleEntry,
  type PlateLine,
  type PlateMap,
} from '@odysseus/shared-schemas';

import { createId } from '../ids/createId';

type LineValue = PlateLine['values'][number];

export interface WellRow {
  line: PlateLine | undefined;
  value: LineValue | undefined;
  heldValues: LineValue[];
  text: string;
  isTextMixed: boolean;
  amount: string;
  isAmountMixed: boolean;
  unit: string;
  seriesId: string | undefined;
}

const sharedOf = (texts: readonly string[]) => {
  const distinct = new Set(texts);
  return { shared: distinct.size === 1 ? [...distinct][0] : '', isMixed: distinct.size > 1 };
};

const isOnWells = (card: PlateMap, keys: readonly string[], line: PlateLine) =>
  keys.some(key => card.samples[key]?.[line.id]);

export function wellRows(card: PlateMap, keys: readonly string[]): WellRow[] {
  return card.lines
    .filter(line => isOnWells(card, keys, line))
    .map(line => {
      const cells = keys.map(key => card.samples[key]?.[line.id]);
      const values = cells.map(entry => lineValueOf(line, entry));
      const text = sharedOf(values.map(value => value?.text ?? ''));
      const [firstValue] = values;
      const amount = sharedOf(cells.map(entry => entry?.amount ?? ''));
      return {
        line,
        value: firstValue && values.every(value => value === firstValue) ? firstValue : undefined,
        heldValues: [...new Set(values.filter(value => value !== undefined))],
        text: text.shared,
        isTextMixed: text.isMixed,
        amount: amount.shared,
        isAmountMixed: amount.isMixed,
        unit: sharedOf(cells.map(entry => entry?.unit ?? '')).shared,
        seriesId: cells.find(entry => entry?.seriesId !== undefined)?.seriesId,
      };
    });
}

export const startingLineId = (card: PlateMap, keys: readonly string[]): string | undefined =>
  wellRows(card, keys)[0]?.line?.id;

export const linesOffWells = (card: PlateMap, keys: readonly string[]): PlateLine[] =>
  card.lines.filter(line => line.name.trim() && !isOnWells(card, keys, line));

export function lineNamed(
  card: PlateMap,
  keys: readonly string[],
  name: string
): PlateLine | undefined {
  const key = normalizeMaterialKey(name);
  return key
    ? linesOffWells(card, keys).find(line => normalizeMaterialKey(line.name) === key)
    : undefined;
}

function valueOnLine(line: PlateLine, moved: LineValue) {
  const found = line.values.find(value => lineValueKey(value) === lineValueKey(moved));
  if (found) return found;
  const created = { id: createId(), text: moved.text, color: moved.color, links: moved.links };
  line.values.push(created);
  return created;
}

function moveAmountNames(
  card: PlateMap,
  fromLineId: string,
  toLineId: string,
  movedValueIds: ReadonlySet<string>
) {
  const prefix = amountLinePrefix(fromLineId);
  for (const key of Object.keys(card.amountNames)) {
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    const [, valueId] = rest.split(':');
    if (!movedValueIds.has(valueId)) continue;
    card.amountNames[`${amountLinePrefix(toLineId)}${rest}`] ??= card.amountNames[key];
    delete card.amountNames[key];
  }
}

export function moveWellsToLine(
  card: PlateMap,
  keys: readonly string[],
  fromId: string,
  toId: string
): void {
  const from = card.lines.find(line => line.id === fromId);
  const to = card.lines.find(line => line.id === toId);
  if (!from || !to) return;
  const movedValues = new Map<string, string>();
  for (const key of keys) {
    const lines = card.samples[key];
    const entry = lines?.[fromId];
    if (!lines || !entry) continue;
    const value = lineValueOf(from, entry);
    const target = value && valueOnLine(to, value);
    if (value && target) movedValues.set(value.id, target.id);
    lines[toId] = target ? { ...entry, valueId: target.id } : entry;
    delete lines[fromId];
  }
  const stillHeld = new Set(Object.values(card.samples).map(lines => lines[fromId]?.valueId));
  const moved = new Set<string>();
  for (const [fromValueId, toValueId] of movedValues) {
    if (stillHeld.has(fromValueId)) continue;
    moveValueKeys(card, fromValueId, toValueId);
    moved.add(toValueId);
  }
  moveAmountNames(card, fromId, toId, moved);
}

function writeCells(
  card: PlateMap,
  keys: readonly string[],
  lineId: string,
  change: (entry: SampleEntry) => void
): void {
  for (const key of keys) {
    const lines = (card.samples[key] ??= {});
    const entry = { ...lines[lineId] };
    change(entry);
    const { unit } = entry;
    if (isFilledEntry(entry)) lines[lineId] = entry;
    else if (unit) lines[lineId] = { unit };
    else delete lines[lineId];
    if (!Object.keys(lines).length) delete card.samples[key];
  }
}

function lineFor(card: PlateMap, lineId: string | undefined): PlateLine {
  const existing = card.lines.find(line => line.id === lineId);
  if (existing) return existing;
  const created: PlateLine = { id: lineId ?? createId(), name: '', values: [], role: 'auto' };
  card.lines.push(created);
  return created;
}

const isHeldOnlyBy = (card: PlateMap, line: PlateLine, valueId: string, keys: readonly string[]) =>
  Object.keys(card.samples).every(
    key => keys.includes(key) || card.samples[key][line.id]?.valueId !== valueId
  );

export function setWellsText(
  card: PlateMap,
  keys: readonly string[],
  lineId: string | undefined,
  text: string
): void {
  const line = lineFor(card, lineId);
  if (!text.trim()) {
    writeCells(card, keys, line.id, entry => delete entry.valueId);
    return;
  }
  const held = keys.map(key => lineValueOf(line, card.samples[key]?.[line.id]));
  const [first] = held;
  if (first && held.every(value => value === first) && isHeldOnlyBy(card, line, first.id, keys)) {
    first.text = text;
    return;
  }
  let value = line.values.find(candidate => lineValueKey(candidate) === plateValueKey(text));
  if (!value) {
    value = { id: createId(), text };
    line.values.push(value);
  }
  const valueId = value.id;
  writeCells(card, keys, line.id, entry => {
    entry.valueId = valueId;
  });
}

export function setWellsInstance(
  card: PlateMap,
  keys: readonly string[],
  lineId: string | undefined,
  link: MaterialLink,
  text: string
): void {
  const line = lineFor(card, lineId);
  let value = line.values.find(candidate =>
    candidate.links?.some(held => held.instanceId === link.instanceId)
  );
  if (!value) {
    value = { id: createId(), text, links: [link] };
    line.values.push(value);
  }
  const valueId = value.id;
  writeCells(card, keys, line.id, entry => {
    entry.valueId = valueId;
  });
}

export function setWellsAmount(
  card: PlateMap,
  keys: readonly string[],
  lineId: string | undefined,
  amount: string
): void {
  writeCells(card, keys, lineFor(card, lineId).id, entry => {
    delete entry.seriesId;
    delete entry.seriesPoint;
    if (amount.trim()) entry.amount = amount;
    else delete entry.amount;
  });
}

export function setWellsUnit(
  card: PlateMap,
  keys: readonly string[],
  lineId: string | undefined,
  unit: string
): void {
  writeCells(card, keys, lineFor(card, lineId).id, entry => {
    if (unit) entry.unit = unit;
    else delete entry.unit;
  });
}

export function removeLineFromWells(card: PlateMap, keys: readonly string[], lineId: string): void {
  for (const key of keys) {
    const lines = card.samples[key];
    if (!lines) continue;
    delete lines[lineId];
    if (!Object.keys(lines).length) delete card.samples[key];
  }
}

export function recolorValue(card: PlateMap, valueId: string, color: string): void {
  const value = card.lines.flatMap(line => line.values).find(candidate => candidate.id === valueId);
  if (value) value.color = color;
}

export function renameLine(card: PlateMap, lineId: string, name: string): void {
  const line = card.lines.find(candidate => candidate.id === lineId);
  if (line) line.name = name.trim();
}

export function setRatioPartner(card: PlateMap, lineId: string, partnerId: string): void {
  const line = card.lines.find(candidate => candidate.id === lineId);
  if (!line) return;
  if (partnerId) line.ratioTo = partnerId;
  else delete line.ratioTo;
}

export function renameValue(card: PlateMap, valueId: string, text: string): void {
  const value = card.lines.flatMap(line => line.values).find(candidate => candidate.id === valueId);
  if (value && text.trim()) value.text = text.trim();
}

export interface HeldName {
  valueId: string;
  text: string;
  links: MaterialLink[] | undefined;
}

export function heldNames(card: PlateMap, keys: readonly string[]): Map<string, HeldName> {
  const held = new Map<string, HeldName>();
  for (const row of wellRows(card, keys)) {
    if (row.line && row.value)
      held.set(row.line.id, {
        valueId: row.value.id,
        text: row.value.text,
        links: row.value.links,
      });
  }
  return held;
}

export interface NameElsewhere {
  text: string;
  wellCount: number;
  labwareName: string | undefined;
}

const VESSEL_OF_KEY = /^[^:#]+/;

export function nameElsewhere(
  card: PlateMap,
  lineId: string,
  valueId: string,
  keys: readonly string[]
): NameElsewhere | undefined {
  const value = card.lines
    .find(line => line.id === lineId)
    ?.values.find(candidate => candidate.id === valueId);
  const selected = new Set(keys);
  const outside = Object.entries(card.samples)
    .filter(([key, lines]) => !selected.has(key) && lines[lineId]?.valueId === valueId)
    .map(([key]) => key.match(VESSEL_OF_KEY)?.[0]);
  if (!value || !outside.length) return undefined;
  const labware = new Set(outside);
  const [onlyPlateId] = labware;
  return {
    text: value.text,
    wellCount: outside.length,
    labwareName:
      labware.size === 1 ? card.plates.find(plate => plate.id === onlyPlateId)?.name : undefined,
  };
}

export function toggleIndicatorPart(
  card: PlateMap,
  lineId: string,
  part: NonNullable<PlateLine['hiddenIndicators']>[number]
): void {
  const line = card.lines.find(candidate => candidate.id === lineId);
  if (!line) return;
  const hidden = new Set(line.hiddenIndicators);
  if (hidden.has(part)) hidden.delete(part);
  else hidden.add(part);
  if (hidden.size) line.hiddenIndicators = [...hidden];
  else delete line.hiddenIndicators;
}

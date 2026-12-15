import { normalizeMaterialKey } from './materialKey';

import type { LineValue, SampleEntry, PlateLine, PlateMap } from './protocolFileSchemas';

const VALUE_COLORS = [
  '#6fa8e8',
  '#5cc8bd',
  '#b48ee6',
  '#e88fbf',
  '#8b9cf0',
  '#b8d36a',
  '#d07edb',
  '#8fd3e8',
] as const;
const BAND_COLORS = [
  '#f0b35b',
  '#e8875a',
  '#6fbf73',
  '#c9ccd3',
  '#e07a8f',
  '#e3d36b',
  '#b8875a',
  '#8fdcb0',
] as const;

export const plateValueKey = (text: string) => text.trim().toLowerCase();

export function lineValueKey(value: LineValue): string {
  const instances = (value.links ?? []).filter(link => link.instanceId);
  const pinned = instances.length === 1 ? `|${instances[0].instanceId}` : '';
  return `${plateValueKey(value.text)}${pinned}`;
}

export const isFilledEntry = (cell: SampleEntry | undefined): cell is SampleEntry =>
  !!cell && (!!cell.valueId || !!cell.amount?.trim() || cell.seriesId !== undefined);

export const isWellFilled = (plateMap: Pick<PlateMap, 'samples'>, wellKey: string): boolean =>
  Object.values(plateMap.samples[wellKey] ?? {}).some(isFilledEntry);

type WellsInUse = Pick<PlateMap, 'samples' | 'control'>;

export const isWellUsed = (plateMap: WellsInUse, wellKey: string): boolean =>
  isWellFilled(plateMap, wellKey) || plateMap.control[wellKey] !== undefined;

export const usedWellKeys = (plateMap: WellsInUse): string[] =>
  [...new Set([...Object.keys(plateMap.samples), ...Object.keys(plateMap.control)])].filter(key =>
    isWellUsed(plateMap, key)
  );

export const lineValueOf = (
  line: PlateLine,
  cell: SampleEntry | undefined
): LineValue | undefined =>
  cell?.valueId ? line.values.find(value => value.id === cell.valueId) : undefined;

const cellsOn = (plateMap: PlateMap, line: PlateLine) =>
  Object.values(plateMap.samples).map(lines => lines[line.id]);

const hasSeries = (plateMap: PlateMap, line: PlateLine) =>
  cellsOn(plateMap, line).some(cell => cell?.seriesId !== undefined);

type WellLines = PlateMap['samples'][string];

function varies(line: PlateLine, wells: readonly WellLines[]): boolean {
  const cells = wells.map(lines => lines[line.id]);
  if (cells.some(cell => cell?.seriesId !== undefined)) return true;
  const texts = new Set(
    cells
      .filter(isFilledEntry)
      .map(
        cell =>
          `${plateValueKey(lineValueOf(line, cell)?.text ?? '')}|${cell.amount?.trim() ?? ''}|${cell.unit ?? ''}`
      )
  );
  return texts.size > 1;
}

function wellsByPlate(plateMap: PlateMap): WellLines[][] {
  const byPlate = new Map<string, WellLines[]>();
  for (const [key, lines] of Object.entries(plateMap.samples)) {
    const plateId = plateMap.plates.find(plate => key.startsWith(`${plate.id}:`))?.id ?? '';
    const wells = byPlate.get(plateId) ?? [];
    wells.push(lines);
    byPlate.set(plateId, wells);
  }
  return [...byPlate.values()];
}

export function colorLinesOf(plateMap: PlateMap): PlateLine[] {
  const taken = [
    ...plateMap.lines.filter(line => line.role === 'fill'),
    ...plateMap.lines.filter(line => line.role === 'auto' && hasSeries(plateMap, line)),
  ];
  const sharesNoWell = (line: PlateLine) => !taken.some(other => holdsBoth(plateMap, other, line));
  for (const wells of wellsByPlate(plateMap)) {
    if (wells.some(lines => taken.some(line => lines[line.id]))) continue;
    const varying = plateMap.lines.find(
      line => line.role === 'auto' && varies(line, wells) && sharesNoWell(line)
    );
    if (varying) taken.push(varying);
  }
  return taken;
}

function mergeValueInto(
  plateMap: PlateMap,
  line: PlateLine,
  from: LineValue,
  into: LineValue
): void {
  for (const cell of cellsOn(plateMap, line)) {
    if (cell?.valueId === from.id) cell.valueId = into.id;
  }
  into.color ??= from.color;
  into.links ??= from.links;
  line.values.splice(line.values.indexOf(from), 1);
}

function mergeSameValues(plateMap: PlateMap, line: PlateLine): void {
  const byKey = new Map<string, LineValue>();
  for (const value of [...line.values]) {
    const key = lineValueKey(value);
    const kept = byKey.get(key);
    if (kept) mergeValueInto(plateMap, line, value, kept);
    else byKey.set(key, value);
  }
}

const sharesValue = (a: PlateLine, b: PlateLine) => {
  const keys = new Set(a.values.map(lineValueKey));
  return b.values.some(value => keys.has(lineValueKey(value)));
};

const sharesName = (a: PlateLine, b: PlateLine) => {
  const key = normalizeMaterialKey(a.name);
  return !!key && key === normalizeMaterialKey(b.name);
};

const holdsBoth = (plateMap: PlateMap, a: PlateLine, b: PlateLine) =>
  Object.values(plateMap.samples).some(lines => lines[a.id] && lines[b.id]);

function findTwinLines(plateMap: PlateMap): [PlateLine, PlateLine] | undefined {
  for (const [index, kept] of plateMap.lines.entries()) {
    const twin = plateMap.lines
      .slice(index + 1)
      .find(
        other =>
          (sharesName(kept, other) || sharesValue(kept, other)) && !holdsBoth(plateMap, kept, other)
      );
    if (twin) return [kept, twin];
  }
  return undefined;
}

function mergeLineInto(plateMap: PlateMap, from: PlateLine, into: PlateLine): void {
  for (const lines of Object.values(plateMap.samples)) {
    if (!lines[from.id]) continue;
    lines[into.id] = lines[from.id];
    delete lines[from.id];
  }
  into.values.push(...from.values);
  into.name ||= from.name;
  into.links ??= from.links;
  if (into.role === 'auto') into.role = from.role;
  into.ratioTo ??= from.ratioTo;
  for (const line of plateMap.lines) {
    if (line.ratioTo === from.id) line.ratioTo = into.id;
  }
  if (into.ratioTo === into.id) delete into.ratioTo;
  plateMap.lines.splice(plateMap.lines.indexOf(from), 1);
}

function pruneUnused(plateMap: PlateMap): void {
  const linesById = new Map(plateMap.lines.map(line => [line.id, line]));
  for (const [key, lines] of Object.entries(plateMap.samples)) {
    for (const [lineId, cell] of Object.entries(lines)) {
      const line = linesById.get(lineId);
      if (line && cell.valueId && !lineValueOf(line, cell)) delete cell.valueId;
      const { unit } = cell;
      if (!line || (!isFilledEntry(cell) && !unit)) delete lines[lineId];
    }
    if (!Object.keys(lines).length) delete plateMap.samples[key];
  }
  for (const key of Object.keys(plateMap.stainedIn)) {
    if (!isWellFilled(plateMap, key)) delete plateMap.stainedIn[key];
  }
  const sampleEntries = Object.values(plateMap.samples).flatMap(lines => Object.entries(lines));
  const usedLines = new Set(sampleEntries.map(([lineId]) => lineId));
  const usedValues = new Set(sampleEntries.map(([, cell]) => cell.valueId));
  const usedSeries = new Set(sampleEntries.map(([, cell]) => cell.seriesId));
  for (const seriesId of Object.keys(plateMap.seriesDirections)) {
    if (!usedSeries.has(seriesId)) delete plateMap.seriesDirections[seriesId];
  }
  plateMap.lines = plateMap.lines.filter(line => usedLines.has(line.id));
  for (const line of plateMap.lines) {
    if (line.ratioTo && !usedLines.has(line.ratioTo)) delete line.ratioTo;
  }
  for (const line of plateMap.lines)
    line.values = line.values.filter(value => usedValues.has(value.id));
}

function unifyPlateValues(plateMap: PlateMap): void {
  for (let twins = findTwinLines(plateMap); twins; twins = findTwinLines(plateMap)) {
    mergeLineInto(plateMap, twins[1], twins[0]);
  }
  for (const line of plateMap.lines) mergeSameValues(plateMap, line);
}

function nextValueColor(plateMap: PlateMap): string {
  const uses = new Map<string, number>(VALUE_COLORS.map(color => [color, 0]));
  for (const { color } of plateMap.lines.flatMap(line => line.values)) {
    const count = color === undefined ? undefined : uses.get(color);
    if (color !== undefined && count !== undefined) uses.set(color, count + 1);
  }
  const fewest = Math.min(...uses.values());
  return VALUE_COLORS.find(color => uses.get(color) === fewest) ?? VALUE_COLORS[0];
}

const bandValuesOf = (plateMap: PlateMap): LineValue[] => {
  const colorLines = colorLinesOf(plateMap);
  return plateMap.lines.filter(line => !colorLines.includes(line)).flatMap(line => line.values);
};

const bandColorAt = (index: number) => BAND_COLORS[index % BAND_COLORS.length];

function freeBandColor(index: number, shown: ReadonlySet<string>): string {
  const free = BAND_COLORS.map((_, step) => bandColorAt(index + step)).find(
    color => !shown.has(color)
  );
  return free ?? bandColorAt(index);
}

function orderColorsOf(plateMap: PlateMap): Map<LineValue, string> {
  const values = bandValuesOf(plateMap);
  const shown = new Set(values.flatMap(value => (value.color ? [value.color] : [])));
  const colors = new Map<LineValue, string>();
  for (const [index, value] of values.entries()) {
    if (value.color) continue;
    const color = freeBandColor(index, shown);
    shown.add(color);
    colors.set(value, color);
  }
  return colors;
}

const movedOrderColor = (plateMap: PlateMap, before: ReadonlyMap<LineValue, string>) =>
  [...orderColorsOf(plateMap)].find(([value, color]) => (before.get(value) ?? color) !== color);

function keepOrderColors(plateMap: PlateMap, before: ReadonlyMap<LineValue, string>): void {
  for (
    let moved = movedOrderColor(plateMap, before);
    moved;
    moved = movedOrderColor(plateMap, before)
  ) {
    const [value] = moved;
    value.color = before.get(value);
  }
}

export function normalizePlateMap(plateMap: PlateMap): void {
  const orderColors = orderColorsOf(plateMap);
  pruneUnused(plateMap);
  unifyPlateValues(plateMap);
  keepOrderColors(plateMap, orderColors);
  for (const line of colorLinesOf(plateMap)) {
    for (const value of line.values) value.color ??= nextValueColor(plateMap);
  }
}

export function indicatorColorOf(plateMap: PlateMap, value: LineValue | undefined): string {
  if (value?.color) return value.color;
  return (value && orderColorsOf(plateMap).get(value)) ?? BAND_COLORS[0];
}

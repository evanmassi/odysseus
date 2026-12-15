import {
  indicatorColorOf,
  isFilledEntry,
  isWellFilled,
  lineValueOf,
  type LineValue,
  type PlateMap,
  type Protocol,
  type ProtocolControl,
} from '@odysseus/shared-schemas';

import { plainAmountProgress, plainAmountsOf } from './plainAmounts';
import { controlAt } from './plateControls';
import { solidTint } from './plateLayers';
import { seriesLegendWord } from './plateMapNames';
import { seriesFactorText } from './plateSeries';
import { wellLine } from './wellContents';

import type { LineLayer, ShownRole } from './plateLayers';
import type { SolvedBoard } from '../formulas/boardCalculation';

export interface LegendPart {
  key: string;
  value: LineValue | undefined;
  text: string;
  amount: string;
  role: ShownRole;
  color: string | undefined;
  shade: number;
}

export interface LegendRow {
  key: string;
  wellKeys: string[];
  control: ProtocolControl | undefined;
  parts: LegendPart[];
  missing: LegendPart[];
  everyWellNames: string[];
}

export interface DoseOwner {
  value: LineValue | undefined;
  text: string;
  color: string | undefined;
}

export interface DoseKeyLine {
  key: string;
  owners: DoseOwner[];
  range: string;
  word: string;
}

interface DoseRange {
  amounts: string;
  factor: string;
  word: string;
}

export interface PlateLegend {
  rows: LegendRow[];
  controls: LegendRow[];
  doses: DoseKeyLine[];
}

const CONTENT_ROLES: ReadonlySet<ShownRole> = new Set(['fill', 'band', 'stripe', 'tag']);

function partColor(card: PlateMap, role: ShownRole, value: LineValue | undefined) {
  if (!value) return undefined;
  return role === 'fill' ? value.color : indicatorColorOf(card, value);
}

function partAt(
  card: PlateMap,
  seriesById: Protocol['series'],
  key: string,
  { line, role }: LineLayer,
  board: SolvedBoard
): LegendPart[] {
  const entry = card.samples[key]?.[line.id];
  if (!isFilledEntry(entry)) return [];
  const value = lineValueOf(line, entry);
  const shown = wellLine(card, seriesById, key, line, board);
  const levels =
    value && entry.seriesId === undefined ? plainAmountsOf(card, line.id, value.id).length : 0;
  const name = value?.text.trim();
  const text = name ? name : (shown?.readable ?? '');
  return [
    {
      key: `${line.id}:${value?.id ?? text}`,
      value,
      text,
      amount: levels > 1 ? (shown?.readable ?? '') : '',
      role,
      color: partColor(card, role, value),
      shade: solidTint(levels > 1 ? plainAmountProgress(card, key, line) : undefined),
    },
  ];
}

function wellKindsOf(
  card: PlateMap,
  seriesById: Protocol['series'],
  layers: readonly LineLayer[],
  controls: readonly ProtocolControl[],
  board: SolvedBoard
): LegendRow[] {
  const contentLayers = layers.filter(layer => CONTENT_ROLES.has(layer.role));
  const everyWellLayers = layers.filter(layer => layer.role === 'caption');
  const wellKeys = new Set([
    ...Object.keys(card.samples).filter(key => isWellFilled(card, key)),
    ...Object.keys(card.control),
  ]);
  const kinds = new Map<string, LegendRow>();
  for (const wellKey of wellKeys) {
    const parts = contentLayers.flatMap(layer => partAt(card, seriesById, wellKey, layer, board));
    const control = controlAt(controls, card, wellKey);
    const key = [control?.id ?? '', ...parts.map(part => `${part.key}|${part.amount}`)].join('/');
    const kind = kinds.get(key) ?? {
      key,
      wellKeys: [],
      control,
      parts,
      missing: [],
      everyWellNames: everyWellLayers.flatMap(({ line }) => {
        const text = lineValueOf(line, card.samples[wellKey]?.[line.id])?.text.trim();
        return text ? [text] : [];
      }),
    };
    kind.wellKeys.push(wellKey);
    kinds.set(key, kind);
  }
  return [...kinds.values()];
}

const byFullest = (a: LegendRow, b: LegendRow) =>
  b.parts.length - a.parts.length || b.wellKeys.length - a.wellKeys.length;

const holdsAll = (row: LegendRow, parts: readonly LegendPart[]) =>
  parts.every(part => row.parts.some(held => held.key === part.key));

function withMissing(row: LegendRow, comparedWith: LegendRow | undefined): LegendRow {
  const missing = (comparedWith?.parts ?? []).filter(
    part => !row.parts.some(held => held.key === part.key)
  );
  return { ...row, missing };
}

function closestFuller(row: LegendRow, rows: readonly LegendRow[]): LegendRow | undefined {
  const fuller = rows.filter(
    other => other.parts.length > row.parts.length && holdsAll(other, row.parts)
  );
  const fewest = Math.min(...fuller.map(other => other.parts.length));
  const [closest, ...tied] = fuller.filter(other => other.parts.length === fewest);
  if (!closest) return undefined;
  return tied.every(other => holdsAll(other, closest.parts)) ? closest : undefined;
}

function doseKeyLines(
  card: PlateMap,
  seriesById: Protocol['series'],
  layers: readonly LineLayer[],
  board: SolvedBoard
): DoseKeyLine[] {
  const lines = new Map<string, { key: string; owners: DoseOwner[]; range: DoseRange }>();
  const addLine = (owner: DoseOwner, range: DoseRange, wellKeys: readonly string[]) => {
    const key = `${range.amounts}|${range.factor}|${[...wellKeys].sort().join(',')}`;
    const line = lines.get(key) ?? { key, owners: [], range };
    line.owners.push(owner);
    lines.set(key, line);
  };
  for (const { line, role } of layers.filter(layer => CONTENT_ROLES.has(layer.role))) {
    const runs = new Map<string, { seriesId: string; wellKeys: string[] }>();
    for (const [key, entries] of Object.entries(card.samples)) {
      const entry = entries[line.id];
      if (entry?.seriesId === undefined) continue;
      const runKey = `${entry.seriesId}|${entry.valueId ?? ''}`;
      const run = runs.get(runKey) ?? { seriesId: entry.seriesId, wellKeys: [] };
      run.wellKeys.push(key);
      runs.set(runKey, run);
    }
    for (const { seriesId, wellKeys } of runs.values()) {
      const series = seriesById[seriesId];
      if (!series) continue;
      const pointOf = (key: string) => card.samples[key][line.id].seriesPoint ?? 0;
      const ordered = [...wellKeys].sort((a, b) => pointOf(a) - pointOf(b));
      const readableAt = (key: string) => wellLine(card, seriesById, key, line, board)?.readable;
      const [first, last] = [readableAt(ordered[0]), readableAt(ordered[ordered.length - 1])];
      if (!first || !last) continue;
      const value = lineValueOf(line, card.samples[ordered[0]][line.id]);
      addLine(
        { value, text: value?.text.trim() ?? '', color: partColor(card, role, value) },
        {
          amounts: first === last ? first : `${first} → ${last}`,
          factor: 'top' in series ? seriesFactorText(series, board) : '',
          word: seriesLegendWord(series, board),
        },
        wellKeys
      );
    }
    for (const value of line.values) {
      const amounts = plainAmountsOf(card, line.id, value.id);
      if (amounts.length < 2) continue;
      addLine(
        { value, text: value.text.trim(), color: partColor(card, role, value) },
        {
          amounts: `${amounts[0].text} → ${amounts[amounts.length - 1].text}`,
          factor: '',
          word: 'amount',
        },
        amounts.flatMap(({ keys }) => keys)
      );
    }
  }
  return [...lines.values()].map(({ key, owners, range }) => ({
    key,
    owners,
    word: range.word,
    range: [
      owners.length > 1 ? `${range.amounts} each` : range.amounts,
      range.factor && `${range.factor} dilution`,
    ]
      .filter(Boolean)
      .join(', '),
  }));
}

export function plateLegend(
  card: PlateMap,
  seriesById: Protocol['series'],
  layers: readonly LineLayer[],
  controls: readonly ProtocolControl[],
  board: SolvedBoard
): PlateLegend {
  const kinds = wellKindsOf(card, seriesById, layers, controls, board);
  const sorted = kinds.filter(kind => !kind.control).sort(byFullest);
  const isOnlyEveryWell = sorted.length === 1 && !sorted[0].parts.length;
  const others = isOnlyEveryWell ? [] : sorted;
  const placeOf = (row: LegendRow) => (row.control ? controls.indexOf(row.control) : -1);
  const controlRows = kinds
    .filter(kind => kind.control)
    .sort((a, b) => placeOf(a) - placeOf(b) || byFullest(a, b));
  const fullest = others[0] ?? controlRows[0];
  return {
    rows: others.map(row => withMissing(row, closestFuller(row, others))),
    controls: controlRows.map(row => withMissing(row, fullest)),
    doses: doseKeyLines(card, seriesById, layers, board),
  };
}

import {
  lineValueOf,
  type MaterialItem,
  type MaterialInstance,
  type Protocol,
  type ProtocolSeries,
} from '@odysseus/shared-schemas';

import { nameKey, type SolvedBoard } from '../formulas/boardCalculation';
import { formatCount } from '../formulas/quantities';
import { cellCount } from '../plateMap/cellRatios';
import { labwareOf, labwareTypeAt } from '../plateMap/labwareCatalog';
import { seriesDilutionFactor } from '../plateMap/plateSeries';
import { SAMPLE_NOUNS, WELLS, type SampleNoun } from '../terms/termList';

import { CELL_TYPES } from './materialCatalog';
import { instanceSubjectNames } from './materialInstances';
import { listedMaterials, nameWithoutNotes } from './materialLookup';
import { namedTarget } from './plateLinks';

type CellProtocol = Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>;

interface PlacedCells {
  wells: number;
  cells: number;
  perWell: Map<number, number>;
}

export interface CellDensity {
  text: string;
  perWell: number;
  wells: number;
}

interface CellPlacement extends PlacedCells {
  noun: SampleNoun;
  undiluted: PlacedCells;
}

export interface PlatedCells {
  subject: string;
  material: MaterialItem;
  instance: MaterialInstance | undefined;
  placements: CellPlacement[];
  typedNouns: SampleNoun[];
  dilutionIds: string[];
}

const nothingPlaced = (): PlacedCells => ({ wells: 0, cells: 0, perWell: new Map() });

function place(placed: PlacedCells, count: number): void {
  placed.wells += 1;
  placed.cells += count;
  placed.perWell.set(count, (placed.perWell.get(count) ?? 0) + 1);
}

export function densitiesOf({ perWell }: PlacedCells): CellDensity[] {
  const byText = new Map<string, CellDensity>();
  for (const [count, wells] of [...perWell].sort(([a], [b]) => a - b)) {
    const text = formatCount(count);
    const found = byText.get(text);
    if (found) found.wells += wells;
    else byText.set(text, { text, perWell: count, wells });
  }
  return [...byText.values()];
}

const isDiluted = (series: ProtocolSeries | undefined, board: SolvedBoard): boolean =>
  !!series && 'top' in series && seriesDilutionFactor(series, board) > 1;

const namedInstances = (material: MaterialItem) =>
  (material.instances?.rows ?? []).filter(instance => instance.name.trim());

export const soleInstanceOf = (material: MaterialItem): MaterialInstance | undefined => {
  const instances = namedInstances(material);
  return instances.length === 1 ? instances[0] : undefined;
};

function typedWellNouns(protocol: CellProtocol, material: MaterialItem): SampleNoun[] {
  const rowIds = new Set(
    protocol.values.rows.flatMap(row =>
      'materialId' in row && row.materialId === material.id ? [row.id] : []
    )
  );
  const typed = protocol.values.items.flatMap(item =>
    'name' in item && item.row && rowIds.has(item.row) && item.term?.key === WELLS.key
      ? item.value.trim()
        ? [item.term.noun ?? 'well']
        : []
      : []
  );
  return SAMPLE_NOUNS.filter(noun => typed.includes(noun));
}

export function platedCells(protocol: CellProtocol, board: SolvedBoard): PlatedCells[] {
  const plated = new Map<string, PlatedCells>();
  const subjectNameOf = instanceSubjectNames(protocol);
  const plates = protocol.plateMaps;
  for (const plateMap of plates) {
    for (const [key, lines] of Object.entries(plateMap.samples)) {
      for (const line of plateMap.lines) {
        const value = lineValueOf(line, lines[line.id]);
        const target = value && namedTarget(protocol, value, value.text);
        const count = target ? cellCount(plateMap, protocol.series, key, line, board) : undefined;
        if (!target || count === undefined) continue;
        const { material, instance } = target;
        const subject = instance
          ? subjectNameOf({ material, instance })
          : nameWithoutNotes(material.name);
        const entry = plated.get(nameKey(subject)) ?? {
          subject,
          material,
          instance,
          placements: [],
          typedNouns: [],
          dilutionIds: [],
        };
        const noun = labwareOf(labwareTypeAt(plateMap, key)).kind;
        let placement = entry.placements.find(candidate => candidate.noun === noun);
        if (!placement) {
          placement = { noun, ...nothingPlaced(), undiluted: nothingPlaced() };
          entry.placements.push(placement);
        }
        place(placement, count);
        const seriesId = lines[line.id]?.seriesId;
        if (seriesId === undefined || !isDiluted(protocol.series[seriesId], board)) {
          place(placement.undiluted, count);
        } else if (!entry.dilutionIds.includes(seriesId)) entry.dilutionIds.push(seriesId);
        plated.set(nameKey(subject), entry);
      }
    }
  }
  for (const material of listedMaterials(protocol)) {
    if (!CELL_TYPES.includes(material.type)) continue;
    const instances = namedInstances(material);
    if (instances.length > 1) continue;
    const [instance] = instances;
    const typedNouns = typedWellNouns(protocol, material);
    if (!typedNouns.length) continue;
    const subject = instance
      ? subjectNameOf({ material, instance })
      : nameWithoutNotes(material.name);
    const entry = plated.get(nameKey(subject)) ?? {
      subject,
      material,
      instance,
      placements: [],
      typedNouns: [],
      dilutionIds: [],
    };
    plated.set(nameKey(subject), { ...entry, typedNouns });
  }
  const order = (placement: CellPlacement) => SAMPLE_NOUNS.indexOf(placement.noun);
  return [...plated.values()].map(entry => ({
    ...entry,
    placements: [...entry.placements].sort((a, b) => order(a) - order(b)),
  }));
}

import {
  lineValueOf,
  type MaterialItem,
  type ExperimentDonor,
  type Protocol,
} from '@odysseus/shared-schemas';

import { nameKey, type SolvedBoard } from '../formulas/boardCalculation';
import { cellCount } from '../plateMap/cellRatios';
import { labwareOf, labwareTypeAt } from '../plateMap/labwareCatalog';
import { SAMPLE_NOUNS, WELLS, type SampleNoun } from '../terms/termList';

import { CELL_TYPES } from './materialCatalog';
import { listedMaterials, nameWithoutNotes } from './materialLookup';
import { namedTarget } from './plateLinks';

type CellProtocol = Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>;

export interface CellPlacement {
  noun: SampleNoun;
  wells: number;
  cells: number;
  perWell: Set<number>;
}

export interface PlatedCells {
  subject: string;
  material: MaterialItem;
  donor: ExperimentDonor | undefined;
  placements: CellPlacement[];
  typedNouns: SampleNoun[];
}

const namedDonors = (material: MaterialItem) =>
  (material.donors?.rows ?? []).filter(donor => donor.name.trim());

export const soleDonorOf = (material: MaterialItem): ExperimentDonor | undefined => {
  const donors = namedDonors(material);
  return donors.length === 1 ? donors[0] : undefined;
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
  const plates = protocol.plateMaps;
  for (const plateMap of plates) {
    for (const [key, lines] of Object.entries(plateMap.samples)) {
      for (const line of plateMap.lines) {
        const value = lineValueOf(line, lines[line.id]);
        const target = value && namedTarget(protocol, value, value.text);
        const count = target ? cellCount(plateMap, protocol.series, key, line, board) : undefined;
        if (!target || count === undefined) continue;
        const { material, donor } = target;
        const subject = donor ? donor.name.trim() : nameWithoutNotes(material.name);
        const entry = plated.get(nameKey(subject)) ?? {
          subject,
          material,
          donor,
          placements: [],
          typedNouns: [],
        };
        const noun = labwareOf(labwareTypeAt(plateMap, key)).kind;
        let placement = entry.placements.find(candidate => candidate.noun === noun);
        if (!placement) {
          placement = { noun, wells: 0, cells: 0, perWell: new Set<number>() };
          entry.placements.push(placement);
        }
        placement.wells += 1;
        placement.cells += count;
        placement.perWell.add(count);
        plated.set(nameKey(subject), entry);
      }
    }
  }
  for (const material of listedMaterials(protocol)) {
    if (material.isSetAside || !CELL_TYPES.includes(material.type)) continue;
    const donors = namedDonors(material);
    if (donors.length > 1) continue;
    const [donor] = donors;
    const typedNouns = typedWellNouns(protocol, material);
    if (!typedNouns.length) continue;
    const subject = donor ? donor.name.trim() : nameWithoutNotes(material.name);
    const entry = plated.get(nameKey(subject)) ?? {
      subject,
      material,
      donor,
      placements: [],
      typedNouns: [],
    };
    plated.set(nameKey(subject), { ...entry, typedNouns });
  }
  const order = (placement: CellPlacement) => SAMPLE_NOUNS.indexOf(placement.noun);
  return [...plated.values()].map(entry => ({
    ...entry,
    placements: [...entry.placements].sort((a, b) => order(a) - order(b)),
  }));
}

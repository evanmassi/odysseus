import { normalizePlateMap, isWellFilled } from '@odysseus/shared-schemas';

import { BOARD_COLUMNS } from '../cards/boardGeometry';
import { cardsShowing, closeCardsShowing } from '../cards/createCard';
import { createId } from '../ids/createId';

import { labwareOf, type LabwareType } from './labwareCatalog';
import { cardColumnsFor } from './labwareSizing';
import { activeTabOf, labwareTitle, type PlateMapTab } from './plateMapTabs';
import { shownPlateMap } from './shownPlateMap';
import { isLabelWithin, readWellKey, withWellOwner } from './wellKeys';

import type { PlateFormat, PlateMap, Protocol, ProtocolCard } from '@odysseus/shared-schemas';

export type Labware = Pick<PlateMap, 'plates' | 'otherLabware'>;

export const newPlateMap = (): PlateMap => ({
  id: createId(),
  title: '',
  plates: [],
  otherLabware: [],
  lines: [],
  samples: {},
  seriesDirections: {},
  stain: {},
  stainedIn: {},
  control: {},
});
const NUMBER = /^\d+$/;

function numberAmong(others: readonly PlateMap[], plateMap: PlateMap): void {
  const title = labwareTitle(plateMap);
  const key = title.toLowerCase();
  const isNumberedLike = (other: PlateMap) => {
    const otherKey = labwareTitle(other).toLowerCase();
    return (
      otherKey === key ||
      (otherKey.startsWith(`${key} `) && NUMBER.test(otherKey.slice(key.length + 1)))
    );
  };
  if (!others.some(isNumberedLike)) return;
  const unnumbered = others.filter(
    other => !other.title.trim() && labwareTitle(other).toLowerCase() === key
  );
  const taken = new Set(
    others
      .filter(other => !unnumbered.includes(other))
      .map(other => labwareTitle(other).toLowerCase())
  );
  let number = taken.has(key) ? 2 : 1;
  for (const numbered of [...unnumbered, plateMap]) {
    while (taken.has(`${key} ${number}`)) number += 1;
    numbered.title = `${title} ${number}`;
    number += 1;
  }
}

export function addPlateMap(plateMaps: PlateMap[], plateMap: PlateMap): void {
  numberAmong(plateMaps, plateMap);
  plateMaps.push(plateMap);
}

export function renamePlateMap(
  plateMaps: readonly PlateMap[],
  plateMapId: string,
  title: string
): void {
  const plateMap = plateMaps.find(candidate => candidate.id === plateMapId);
  if (!plateMap) return;
  plateMap.title = title;
  if (!title) {
    numberAmong(
      plateMaps.filter(other => other !== plateMap),
      plateMap
    );
  }
}

export function addPlateMapCopy(plateMaps: PlateMap[], copy: PlateMap): void {
  const base = `${labwareTitle(copy)} copy`;
  const taken = new Set(plateMaps.map(other => labwareTitle(other).toLowerCase()));
  let title = base;
  for (let number = 2; taken.has(title.toLowerCase()); number += 1) title = `${base} ${number}`;
  copy.title = title;
  plateMaps.push(copy);
}

export function removePlateMap(
  draft: Pick<Protocol, 'plateMaps' | 'cards'>,
  plateMapId: string
): void {
  draft.plateMaps = draft.plateMaps.filter(plateMap => plateMap.id !== plateMapId);
  closeCardsShowing(draft, plateMapId);
}

const MOST_OF_A_KIND = 48;

const isPlateType = (type: LabwareType): type is PlateFormat => 'rows' in labwareOf(type);

export function labwareCountOf(labware: Labware, type: LabwareType): number {
  if (isPlateType(type)) return labware.plates.filter(plate => plate.labware === type).length;
  return labware.otherLabware.find(set => set.labware === type)?.count ?? 0;
}

export function withLabwareCount(labware: Labware, type: LabwareType, wanted: number): Labware {
  const count = Math.max(0, Math.min(MOST_OF_A_KIND, Math.round(wanted) || 0));
  if (isPlateType(type)) {
    const same = labware.plates.filter(plate => plate.labware === type);
    const added = Array.from({ length: Math.max(0, count - same.length) }, () => ({
      id: createId(),
      labware: type,
      name: '',
    }));
    const dropped = new Set(same.slice(count).map(plate => plate.id));
    return {
      plates: [...labware.plates.filter(plate => !dropped.has(plate.id)), ...added],
      otherLabware: labware.otherLabware,
    };
  }
  const { plates } = labware;
  const existing = labware.otherLabware.find(set => set.labware === type);
  if (!count) return { plates, otherLabware: labware.otherLabware.filter(set => set !== existing) };
  if (existing) {
    return {
      plates,
      otherLabware: labware.otherLabware.map(set => (set === existing ? { ...set, count } : set)),
    };
  }
  return {
    plates,
    otherLabware: [...labware.otherLabware, { id: createId(), labware: type, count }],
  };
}

export const hasAnyLabware = (labware: Labware) =>
  labware.plates.length + labware.otherLabware.length > 0;

function wellFits(labware: Labware, key: string): boolean {
  const { ownerId, index, label } = readWellKey(key);
  const plate = labware.plates.find(candidate => candidate.id === ownerId);
  if (plate) {
    const plateLabware = labwareOf(plate.labware);
    return 'rows' in plateLabware && isLabelWithin(label, plateLabware.rows, plateLabware.cols);
  }
  const set = labware.otherLabware.find(candidate => candidate.id === ownerId);
  return !!set && Number(index) < set.count;
}

export const wellsLostTo = (plateMap: PlateMap, labware: Labware): number =>
  Object.keys(plateMap.samples).filter(
    key => isWellFilled(plateMap, key) && !wellFits(labware, key)
  ).length;

const onlyFormatOf = (plateMap: PlateMap) =>
  plateMap.plates.length === 1 ? plateMap.plates[0].labware : undefined;

function keepShownTabs(cards: readonly ProtocolCard[], plateMap: PlateMap): void {
  if (!hasAnyLabware(plateMap)) return;
  for (const card of cardsShowing(cards, plateMap.id)) {
    if (card.type === 'plateMap') card.activeTabId = activeTabOf(shownPlateMap(plateMap, card)).id;
  }
}

export function applyLabware(
  draft: Pick<Protocol, 'cards' | 'plateMaps'>,
  plateMapId: string,
  labware: Labware
): void {
  const plateMap = draft.plateMaps.find(candidate => candidate.id === plateMapId);
  if (!plateMap) return;
  const formatBefore = onlyFormatOf(plateMap);
  const titleBefore = labwareTitle(plateMap);
  keepShownTabs(draft.cards, plateMap);
  plateMap.plates = labware.plates;
  plateMap.otherLabware = labware.otherLabware;
  if (labwareTitle(plateMap) !== titleBefore) {
    numberAmong(
      draft.plateMaps.filter(other => other !== plateMap),
      plateMap
    );
  }
  for (const key of Object.keys(plateMap.samples)) {
    if (!wellFits(labware, key)) delete plateMap.samples[key];
  }
  for (const key of Object.keys(plateMap.stain)) {
    if (!wellFits(labware, key)) delete plateMap.stain[key];
  }
  for (const key of Object.keys(plateMap.control)) {
    if (!wellFits(labware, key)) delete plateMap.control[key];
  }
  for (const [key, position] of Object.entries(plateMap.stainedIn)) {
    if (!wellFits(labware, key) || !wellFits(labware, position)) delete plateMap.stainedIn[key];
  }
  normalizePlateMap(plateMap);
  const format = onlyFormatOf(plateMap);
  if (!format || format === formatBefore) return;
  for (const plateCard of cardsShowing(draft.cards, plateMapId)) {
    plateCard.w = cardColumnsFor(format);
    plateCard.x = Math.min(plateCard.x, BOARD_COLUMNS - plateCard.w);
  }
}

export const withPlateFormat = (
  labware: Labware,
  plateId: string,
  format: PlateFormat
): Labware => ({
  plates: labware.plates.map(plate =>
    plate.id === plateId ? { ...plate, labware: format } : plate
  ),
  otherLabware: labware.otherLabware,
});

export const withoutPlate = (labware: Labware, plateId: string): Labware => ({
  plates: labware.plates.filter(plate => plate.id !== plateId),
  otherLabware: labware.otherLabware,
});

type Plate = PlateMap['plates'][number];
export function duplicatePlateAsTab(plateMap: PlateMap, plate: Plate): string {
  const copy: Plate = { ...plate, id: createId(), name: plate.name ? `${plate.name} copy` : '' };
  plateMap.plates.splice(plateMap.plates.indexOf(plate) + 1, 0, copy);
  const isOnPlate = (key: string) => readWellKey(key).ownerId === plate.id;
  const copied = (key: string) => withWellOwner(key, copy.id);
  for (const [key, lines] of Object.entries(plateMap.samples)) {
    if (!isOnPlate(key)) continue;
    plateMap.samples[copied(key)] = Object.fromEntries(
      Object.entries(lines).map(([lineId, entry]) => [lineId, { ...entry }])
    );
  }
  for (const [key, stainId] of Object.entries(plateMap.stain)) {
    if (isOnPlate(key)) plateMap.stain[copied(key)] = stainId;
  }
  for (const [key, controlId] of Object.entries(plateMap.control)) {
    if (isOnPlate(key)) plateMap.control[copied(key)] = controlId;
  }
  for (const [key, position] of Object.entries(plateMap.stainedIn)) {
    if (isOnPlate(key)) plateMap.stainedIn[copied(key)] = copied(position);
  }
  return copy.id;
}

export function duplicateOfTab(plateMap: PlateMap, tab: PlateMapTab): PlateMap {
  const freshIds = new Map<string, string>();
  const copy = structuredClone(plateMap);
  copy.id = createId();
  if (tab.kind === 'plate') {
    const plate = {
      ...tab.plate,
      id: createId(),
      name: tab.plate.name ? `${tab.plate.name} copy` : '',
    };
    freshIds.set(tab.plate.id, plate.id);
    copy.plates = [plate];
    copy.otherLabware = [];
    delete copy.otherLabwareTabName;
  } else {
    copy.plates = [];
    copy.otherLabwareTabName = plateMap.otherLabwareTabName
      ? `${plateMap.otherLabwareTabName} copy`
      : undefined;
    copy.otherLabware = plateMap.otherLabware.map(set => {
      const fresh = { ...set, id: createId() };
      freshIds.set(set.id, fresh.id);
      return fresh;
    });
  }
  const renamedKey = (key: string) => {
    const freshId = freshIds.get(readWellKey(key).ownerId);
    return freshId && withWellOwner(key, freshId);
  };
  const renamed = <Value>(record: Record<string, Value>): Record<string, Value> =>
    Object.fromEntries(
      Object.entries(record).flatMap(([key, value]) => {
        const fresh = renamedKey(key);
        return fresh ? [[fresh, value]] : [];
      })
    );
  copy.samples = renamed(copy.samples);
  copy.stain = renamed(copy.stain);
  copy.control = renamed(copy.control);
  copy.stainedIn = Object.fromEntries(
    Object.entries(copy.stainedIn).flatMap(([key, position]) => {
      const [freshKey, freshPosition] = [renamedKey(key), renamedKey(position)];
      return freshKey && freshPosition ? [[freshKey, freshPosition]] : [];
    })
  );
  return copy;
}

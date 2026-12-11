import {
  normalizeMaterialKey,
  normalizePlateMap,
  type Protocol,
  type PlateMap,
} from '@odysseus/shared-schemas';

import {
  plateAmounts,
  plateMapCounts,
  type PlateAmount,
  type PlateMapCount,
} from '../plateMap/plateMapNames';

export type PlateRowSource =
  | { kind: 'count'; count: PlateMapCount }
  | { kind: 'amount'; amount: PlateAmount };

export interface PlateValueRow {
  id: string;
  plateId: string;
  name: string;
  source: PlateRowSource;
}

export function plateValueRows(plateMap: PlateMap): PlateValueRow[] {
  const counts = plateMapCounts(plateMap)
    .filter(count => count.kind !== 'total' || count.count > 1)
    .map(
      (count): PlateValueRow => ({
        id: `${plateMap.id}:${count.key}`,
        plateId: plateMap.id,
        name: count.name,
        source: { kind: 'count', count },
      })
    );
  const amounts = plateAmounts(plateMap).map(
    (amount): PlateValueRow => ({
      id: `${plateMap.id}:${amount.key}`,
      plateId: plateMap.id,
      name: amount.name,
      source: { kind: 'amount', amount },
    })
  );
  return [...counts, ...amounts];
}

const plateOf = (draft: Protocol, plateId: string): PlateMap | undefined =>
  draft.plateMaps.find(plateMap => plateMap.id === plateId);

function editPlate(draft: Protocol, plateId: string, change: (plateMap: PlateMap) => void) {
  const plateMap = plateOf(draft, plateId);
  if (!plateMap) return;
  change(plateMap);
  normalizePlateMap(plateMap);
}

export function setPlateRowValue(draft: Protocol, row: PlateValueRow, typed: string): void {
  if (row.source.kind !== 'amount') return;
  const from = row.source.amount.source;
  editPlate(draft, row.plateId, plateMap => {
    for (const key of from.keys) {
      const entry = plateMap.samples[key]?.[from.lineId];
      if (entry) entry.amount = typed;
    }
  });
}

export function setPlateRowUnit(draft: Protocol, row: PlateValueRow, unit: string): void {
  if (row.source.kind !== 'amount') return;
  const from = row.source.amount.source;
  editPlate(draft, row.plateId, plateMap => {
    for (const key of from.keys) {
      const entry = plateMap.samples[key]?.[from.lineId];
      if (entry) entry.unit = unit;
    }
  });
}

export const canRemovePlateRow = (row: PlateValueRow) =>
  row.source.kind === 'amount' || row.source.count.kind === 'value';

export function removePlateRow(draft: Protocol, row: PlateValueRow): void {
  editPlate(draft, row.plateId, plateMap => {
    const { source } = row;
    if (source.kind === 'count') {
      const textKey = normalizeMaterialKey(source.count.subject);
      for (const line of plateMap.lines) {
        const valueIds = new Set(
          line.values
            .filter(value => normalizeMaterialKey(value.text.trim()) === textKey)
            .map(value => value.id)
        );
        for (const lines of Object.values(plateMap.samples)) {
          const entry = lines[line.id];
          if (entry?.valueId && valueIds.has(entry.valueId)) delete entry.valueId;
        }
      }
      return;
    }
    const from = source.amount.source;
    for (const key of from.keys) {
      const entry = plateMap.samples[key]?.[from.lineId];
      if (!entry) continue;
      delete entry.amount;
      delete entry.unit;
    }
  });
}

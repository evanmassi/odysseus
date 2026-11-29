import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { createId } from '../ids/createId';

import {
  dosedRows,
  panelStainings,
  type PanelLayout,
  type PanelMarker,
} from './flowCytometryPanel';

import type { FlowCytometryPanel, Stain } from '@odysseus/shared-schemas';

export interface MarkerColumn {
  marker: PanelMarker;
  color: string;
  laserColor: string;
  label: string;
}

const markerLabel = (marker: PanelMarker): string =>
  [marker.markerName, marker.fluor].filter(Boolean).join(' ') ||
  ([marker.material?.name.trim()].find(Boolean) ?? 'Marker');

export const markerColumns = (layout: PanelLayout): MarkerColumn[] =>
  layout.lasers.flatMap(laser =>
    laser.slots.flatMap(slot =>
      slot.markers.map(marker => ({
        marker,
        color: marker.fluorColor ?? slot.color,
        laserColor: laser.color,
        label: markerLabel(marker),
      }))
    )
  );

const newStain = (name: string, rowIds: string[]): Stain => ({
  id: createId(),
  name,
  markerIds: rowIds,
  plus: [],
});

const rowIdsOf = (columns: readonly MarkerColumn[]) => columns.map(column => column.marker.row.id);

export const fullStain = (columns: readonly MarkerColumn[]): Stain =>
  newStain('Full stain', rowIdsOf(columns));

const rowIdsInStep = (panel: FlowCytometryPanel, staining: string): string[] => {
  const key = normalizeMaterialKey(staining);
  return [
    ...new Set(
      dosedRows(panel)
        .filter(row => normalizeMaterialKey(row.staining) === key)
        .map(row => row.stainedWith)
    ),
  ];
};

export const stepsInUse = (panel: FlowCytometryPanel): string[] =>
  panelStainings(panel).filter(staining => rowIdsInStep(panel, staining).length);

export const stepStain = (panel: FlowCytometryPanel, staining: string): Stain =>
  newStain(staining, rowIdsInStep(panel, staining));

export interface StainBranch {
  step: string;
  rowIds: ReadonlySet<string>;
  plus: Stain['plus'];
}

export function stainBranches(panel: FlowCytometryPanel, stain: Stain): StainBranch[] {
  const rows = dosedRows(panel);
  const present = new Set([
    ...rows
      .filter(row => stain.markerIds.includes(row.stainedWith))
      .map(row => normalizeMaterialKey(row.staining)),
    ...stain.plus.map(plus => normalizeMaterialKey(plus.staining)),
  ]);
  present.delete('');
  const steps = [...panelStainings(panel), ...stain.plus.map(plus => plus.staining.trim())].filter(
    (step, at, all) => {
      const key = normalizeMaterialKey(step);
      return present.has(key) && all.findIndex(other => normalizeMaterialKey(other) === key) === at;
    }
  );
  return steps.map(step => {
    const key = normalizeMaterialKey(step);
    return {
      step,
      rowIds: new Set(
        rows.filter(row => normalizeMaterialKey(row.staining) === key).map(row => row.stainedWith)
      ),
      plus: stain.plus.filter(plus => normalizeMaterialKey(plus.staining) === key),
    };
  });
}

export const unstainedControl = (): Stain => newStain('Unstained', []);

export const emptyStain = (): Stain => newStain('New stain', []);

export const singleStains = (columns: readonly MarkerColumn[]): Stain[] =>
  columns.map(column => newStain(`Single ${column.label}`, [column.marker.row.id]));

export function fmoStain(
  columns: readonly MarkerColumn[],
  leftOutRowId: string
): Stain | undefined {
  const leftOut = columns.find(column => column.marker.row.id === leftOutRowId);
  if (!leftOut) return undefined;
  return newStain(
    `FMO ${[leftOut.marker.markerName].find(Boolean) ?? leftOut.label}`,
    rowIdsOf(columns.filter(column => column !== leftOut))
  );
}

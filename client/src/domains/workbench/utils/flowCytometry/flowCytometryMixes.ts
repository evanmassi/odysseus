import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { MIX } from '../terms/termList';
import { lowerLead } from '../values/valueNames';

import { distinctNames, nameLengths } from './flowCytometryNameParts';
import { dosedRows, type DosedRow } from './flowCytometryPanel';

import type { FlowCytometryPanel, Stain } from '@odysseus/shared-schemas';

type PanelRow = FlowCytometryPanel['markers'][number];
type StainPlus = Stain['plus'][number];

export const STAINING_MIXES_TITLE = 'Staining mixes';

export interface Mix {
  key: string;
  parts: string[];
  name: string;
  stains: Stain[];
  rows: DosedRow[];
  plus: StainPlus[];
}

export interface StainingMixes {
  staining: string;
  mixes: Mix[];
  stainsWithout: Stain[];
}

export interface PanelMixes {
  stainings: StainingMixes[];
  rowsWithoutStaining: PanelRow[];
}

export function usedStainings(panel: FlowCytometryPanel): string[] {
  const byKey = new Map<string, string>();
  const stainings = [
    ...dosedRows(panel).map(row => row.staining),
    ...panel.stains.flatMap(stain => stain.plus.map(plus => plus.staining)),
  ];
  for (const staining of stainings) {
    const key = normalizeMaterialKey(staining);
    if (key && !byKey.has(key)) byKey.set(key, staining.trim());
  }
  return [...byKey.values()];
}

function stainingMixes(panel: FlowCytometryPanel, staining: string): StainingMixes {
  const stainingKey = normalizeMaterialKey(staining);
  const isInStaining = (staining: string) => normalizeMaterialKey(staining) === stainingKey;
  const mixes = new Map<string, Mix>();
  const stainsWithout: Stain[] = [];
  const dosed = dosedRows(panel);
  for (const stain of panel.stains) {
    const rows = dosed.filter(
      row => stain.markerIds.includes(row.stainedWith) && isInStaining(row.staining)
    );
    const plus = stain.plus.filter(entry => isInStaining(entry.staining));
    if (!rows.length && !plus.length) {
      stainsWithout.push(stain);
      continue;
    }
    const ownBuffer = stain.buffers?.[stainingKey];
    const key = [
      stainingKey,
      ...rows.map(row => row.id).sort(),
      ...plus.map(entry => `${entry.materialId}@${entry.amount ?? ''}${entry.unit ?? ''}`).sort(),
      ...(ownBuffer ? [`buffer:${ownBuffer}`] : []),
    ].join('|');
    const mix = mixes.get(key) ?? {
      key,
      parts: [stain.name, staining],
      name: '',
      stains: [],
      rows: rows.filter(
        (row, at) => rows.findIndex(other => other.materialId === row.materialId) === at
      ),
      plus,
    };
    mix.stains.push(stain);
    mixes.set(key, mix);
  }
  return { staining, mixes: [...mixes.values()], stainsWithout };
}

export function panelMixes(panel: FlowCytometryPanel): PanelMixes {
  const stainings = usedStainings(panel).map(staining => stainingMixes(panel, staining));
  const mixes = stainings.flatMap(entry => entry.mixes);
  distinctNames(mixes.map(mix => nameLengths([...mix.parts, lowerLead(MIX)]))).forEach(
    (name, at) => {
      mixes[at].name = name;
    }
  );
  return { stainings, rowsWithoutStaining: panel.markers.filter(row => !row.staining.trim()) };
}

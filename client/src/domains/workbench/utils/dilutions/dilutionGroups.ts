import { cachedPerObject } from '../plateMap/cachedPerObject';
import { seriesDilutionFactor, seriesUnit, togetherLead } from '../plateMap/plateSeries';
import { DILUTION_FACTOR } from '../terms/termList';
import { listWithAnd, lowerLead } from '../values/valueNames';

import { dilutionRuns, isDilutionRun, type DilutionRun } from './dilutionRuns';
import { isCellsPerWell } from './dilutionStock';

import type { SolvedBoard } from '../formulas/boardCalculation';
import type { PlateMap, Protocol } from '@odysseus/shared-schemas';

export interface DilutionGroup {
  key: string;
  runs: DilutionRun[];
  seriesIds: string[];
  subject: string;
  partners: DilutionRun[];
  issue: string | undefined;
}

const seriesWellsOn = cachedPerObject((plateMap: PlateMap) => {
  const wells = new Map<string, Map<string, number>>();
  for (const [key, lines] of Object.entries(plateMap.samples)) {
    for (const entry of Object.values(lines)) {
      if (entry.seriesId === undefined) continue;
      const points = wells.get(entry.seriesId) ?? new Map<string, number>();
      points.set(`${plateMap.id}|${key}`, entry.seriesPoint ?? 0);
      wells.set(entry.seriesId, points);
    }
  }
  return wells;
});

function wellsOf(plateMaps: readonly PlateMap[], seriesId: string): Map<string, number> {
  const wells = new Map<string, number>();
  for (const plateMap of plateMaps) {
    for (const [key, point] of seriesWellsOn(plateMap).get(seriesId) ?? []) wells.set(key, point);
  }
  return wells;
}

const isSameWells = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>) =>
  a.size > 0 && a.size === b.size && [...a].every(([key, point]) => b.get(key) === point);

type Mismatch = 'wells' | 'factor';

const MISMATCH_TEXT: Readonly<Record<Mismatch, string>> = {
  wells: 'they are no longer in the same wells at the same steps',
  factor: `their ${lowerLead(DILUTION_FACTOR.word)}s differ`,
};

const groupOf = (runs: DilutionRun[], issue?: string): DilutionGroup => ({
  key: runs[0].key,
  runs,
  seriesIds: runs.flatMap(run => run.seriesIds),
  subject:
    runs.length > 1
      ? runs.map(run => run.subject || 'Unnamed treatment').join(' + ')
      : runs[0].subject,
  partners: [],
  issue,
});

export function dilutionGroups(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series'>,
  board: SolvedBoard
): DilutionGroup[] {
  const runs = dilutionRuns(protocol).filter(run => isDilutionRun(run, board));
  const wells = new Map(runs.map(run => [run, wellsOf(protocol.plateMaps, run.key)]));
  const canJoin = (run: DilutionRun) => !isCellsPerWell(seriesUnit(run.series, board));
  const mismatchOf = (a: DilutionRun, b: DilutionRun): Mismatch | undefined => {
    if (!isSameWells(wells.get(a) ?? new Map(), wells.get(b) ?? new Map())) return 'wells';
    const factor = seriesDilutionFactor(a.series, board);
    return factor > 1 && factor === seriesDilutionFactor(b.series, board) ? undefined : 'factor';
  };

  const saved = new Map<DilutionRun | string, DilutionRun[]>();
  for (const run of runs) {
    const key = canJoin(run) ? togetherLead(protocol.series, run.key) : run;
    saved.set(key, [...(saved.get(key) ?? []), run]);
  }
  const groups: DilutionGroup[] = [];
  const alone: DilutionGroup[] = [];
  for (const members of saved.values()) {
    const [first, ...rest] = members;
    const mismatch = rest.map(run => mismatchOf(first, run)).find(Boolean);
    if (rest.length && !mismatch) {
      groups.push(groupOf(members));
      continue;
    }
    for (const run of members) {
      const others = members.filter(other => other !== run).map(other => other.subject);
      const group = groupOf(
        [run],
        mismatch &&
          `Saved to dilute together with ${listWithAnd(others)}, but ${MISMATCH_TEXT[mismatch]}, so each is worked out on its own.`
      );
      groups.push(group);
      if (!mismatch && canJoin(run)) alone.push(group);
    }
  }
  for (const group of alone) {
    const [run] = group.runs;
    group.partners = alone
      .map(other => other.runs[0])
      .filter(other => other !== run && !mismatchOf(run, other));
  }
  const order = new Map(runs.map((run, at) => [run, at]));
  return groups.sort((a, b) => (order.get(a.runs[0]) ?? 0) - (order.get(b.runs[0]) ?? 0));
}

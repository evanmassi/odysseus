import {
  lineValueOf,
  type MaterialLink,
  type Protocol,
  type PlateMap,
  normalizeMaterialKey,
} from '@odysseus/shared-schemas';

import { MOI_NOTATION } from '../formulas/quantities';
import { linkOwner } from '../materials/plateLinks';
import { cachedPerObjectWith } from '../plateMap/cachedPerObject';
import { plateNameOf, labwareTitle } from '../plateMap/plateMapTabs';
import { seriesUnit, type StepSeries } from '../plateMap/plateSeries';
import { readWellKey } from '../plateMap/wellKeys';

import type { SolvedBoard } from '../formulas/boardCalculation';

interface SeriesRef {
  plateId: string;
  seriesId: string;
}

export interface DilutionRun {
  key: string;
  seriesIds: string[];
  members: SeriesRef[];
  places: string[];
  series: StepSeries;
  subject: string;
  links: MaterialLink[] | undefined;
  color: string | undefined;
  replicatesByPoint: Map<number, number>;
}

interface PlacedRun extends Omit<DilutionRun, 'key' | 'seriesIds' | 'members' | 'places'> {
  ref: SeriesRef;
  place: string;
}

interface PlateRun extends Omit<PlacedRun, 'place'> {
  plateIds: Set<string>;
}

const runsOnPlate = cachedPerObjectWith(
  (plateMap: PlateMap, seriesById: Protocol['series']): PlateRun[] =>
    plateMap.lines.flatMap(line => {
      const runs = new Map<string, PlateRun>();
      for (const [key, lines] of Object.entries(plateMap.samples)) {
        const entry = lines[line.id];
        const series = entry?.seriesId === undefined ? undefined : seriesById[entry.seriesId];
        if (!entry?.seriesId || !series || !('top' in series)) continue;
        const value = lineValueOf(line, entry);
        const run = runs.get(entry.seriesId) ?? {
          ref: { plateId: plateMap.id, seriesId: entry.seriesId },
          plateIds: new Set<string>(),
          series,
          subject: value?.text.trim() ?? '',
          links: value?.links,
          color: value?.color,
          replicatesByPoint: new Map<number, number>(),
        };
        runs.set(entry.seriesId, run);
        run.plateIds.add(readWellKey(key).ownerId);
        const point = entry.seriesPoint ?? 0;
        run.replicatesByPoint.set(point, (run.replicatesByPoint.get(point) ?? 0) + 1);
      }
      return [...runs.values()];
    })
);

export function placeOn(
  plates: readonly PlateMap[],
  plateMap: PlateMap,
  plateIds: ReadonlySet<string>
): string {
  const tabNames = plateMap.plates
    .filter(candidate => plateIds.has(candidate.id))
    .map(candidate => plateNameOf(plateMap, candidate));
  const showsCard = plates.length > 1 || !tabNames.length;
  return [showsCard ? labwareTitle(plateMap) : '', ...tabNames].filter(Boolean).join(' · ');
}

function placedRuns(plates: readonly PlateMap[], seriesById: Protocol['series']): PlacedRun[] {
  return plates.flatMap(plateMap =>
    runsOnPlate(plateMap, seriesById).map(({ plateIds, ...run }) => ({
      ...run,
      place: placeOn(plates, plateMap, plateIds),
    }))
  );
}

function unpaintedRuns(
  protocol: Pick<Protocol, 'materials' | 'series'>,
  painted: ReadonlySet<string>
): DilutionRun[] {
  return Object.entries(protocol.series).flatMap(([seriesId, series]) => {
    if (painted.has(seriesId) || !('top' in series)) return [];
    const material = protocol.materials.items.find(item => item.id === series.materialId);
    const subject = material?.name.trim() ?? '';
    return [
      {
        key: seriesId,
        seriesIds: [seriesId],
        members: [],
        places: [],
        series,
        subject,
        links: material ? [{ materialId: material.id, name: subject }] : undefined,
        color: undefined,
        replicatesByPoint: new Map<number, number>(),
      },
    ];
  });
}

export function dilutionRuns(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series'>
): DilutionRun[] {
  const pooled = new Map<string, DilutionRun>();
  for (const placed of placedRuns(protocol.plateMaps, protocol.series)) {
    const { ref, place, ...run } = placed;
    const key = ref.seriesId;
    const existing = pooled.get(key);
    if (!existing) {
      pooled.set(key, {
        ...run,
        key: ref.seriesId,
        seriesIds: [ref.seriesId],
        members: [ref],
        places: [place],
        replicatesByPoint: new Map(run.replicatesByPoint),
      });
      continue;
    }
    existing.members.push(ref);
    if (!existing.places.includes(place)) existing.places.push(place);
    for (const [point, wells] of run.replicatesByPoint) {
      existing.replicatesByPoint.set(point, (existing.replicatesByPoint.get(point) ?? 0) + wells);
    }
  }
  const runs = [...pooled.values()];
  const painted = new Set(runs.flatMap(run => run.seriesIds));
  return [...runs, ...unpaintedRuns(protocol, painted)];
}

export const isDilutionRun = (run: DilutionRun, board: SolvedBoard): boolean =>
  seriesUnit(run.series, board) !== MOI_NOTATION;

function inOrderMade(seriesById: Protocol['series'], runs: readonly DilutionRun[]): DilutionRun[] {
  const made = new Map(Object.keys(seriesById).map((seriesId, at) => [seriesId, at]));
  return [...runs].sort((a, b) => (made.get(a.key) ?? 0) - (made.get(b.key) ?? 0));
}

export function firstRuns(
  protocol: Pick<Protocol, 'materials' | 'series'>,
  runs: readonly DilutionRun[]
): Map<string, DilutionRun> {
  const firstByOwner = new Map<string, DilutionRun>();
  for (const run of inOrderMade(protocol.series, runs)) {
    const owner = linkOwner(protocol, run, run.subject);
    if (run.subject && !firstByOwner.has(owner)) firstByOwner.set(owner, run);
  }
  return firstByOwner;
}

export function runTags(
  seriesById: Protocol['series'],
  runs: readonly DilutionRun[]
): Map<string, string> {
  const seen = new Map<string, number>();
  return new Map(
    inOrderMade(seriesById, runs)
      .filter(run => run.subject)
      .map(run => {
        const subjectKey = normalizeMaterialKey(run.subject);
        const index = seen.get(subjectKey) ?? 0;
        seen.set(subjectKey, index + 1);
        return [run.key, index ? ` ${index + 1}` : ''];
      })
  );
}

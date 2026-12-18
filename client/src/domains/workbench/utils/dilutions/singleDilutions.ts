import {
  lineValueOf,
  normalizeMaterialKey,
  type LineValue,
  type MaterialLink,
  type PlateMap,
  type Protocol,
} from '@odysseus/shared-schemas';

import { displayValue, readNumber } from '../formulas/quantities';
import { CELL_TYPES } from '../materials/materialCatalog';
import { linkOwner, namedTarget } from '../materials/plateLinks';
import { cachedPerObject } from '../plateMap/cachedPerObject';
import { readWellKey } from '../plateMap/wellKeys';
import { isConcentrationUnit } from '../terms/termLookup';

import { dilutionRuns, placeOn } from './dilutionRuns';

export interface SingleDilution {
  key: string;
  subject: string;
  name: string;
  links: MaterialLink[] | undefined;
  color: string | undefined;
  value: number;
  unit: string;
  wells: number;
  places: string[];
}

interface PlateAmount {
  painted: LineValue;
  value: number;
  unit: string;
  wells: number;
  plateIds: Set<string>;
}

const amountsOn = cachedPerObject((plateMap: PlateMap): PlateAmount[] => {
  const found = new Map<string, PlateAmount>();
  for (const [key, lines] of Object.entries(plateMap.samples)) {
    for (const line of plateMap.lines) {
      const entry = lines[line.id];
      const painted = lineValueOf(line, entry);
      const value = readNumber(entry?.amount ?? '');
      const unit = entry?.unit ?? '';
      if (!entry || entry.seriesId !== undefined || !painted?.text.trim()) continue;
      if (value === undefined || !(value > 0) || !isConcentrationUnit(unit)) continue;
      const amountKey = `${painted.id}|${value}|${unit}`;
      const amount = found.get(amountKey) ?? {
        painted,
        value,
        unit,
        wells: 0,
        plateIds: new Set(),
      };
      amount.wells += 1;
      amount.plateIds.add(readWellKey(key).ownerId);
      found.set(amountKey, amount);
    }
  }
  return [...found.values()];
});

export function singleDilutions(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series'>
): SingleDilution[] {
  const singles = new Map<string, SingleDilution>();
  for (const plateMap of protocol.plateMaps) {
    for (const { painted, value, unit, wells, plateIds } of amountsOn(plateMap)) {
      const subject = painted.text.trim();
      const target = namedTarget(protocol, painted, subject);
      if (target && CELL_TYPES.includes(target.material.type)) continue;
      const owner = linkOwner(protocol, painted, subject);
      const key = `single:${owner}:${value} ${unit}`;
      const place = placeOn(protocol.plateMaps, plateMap, plateIds);
      const single = singles.get(key) ?? {
        key,
        subject,
        name: subject,
        links: painted.links,
        color: painted.color,
        value,
        unit,
        wells: 0,
        places: [],
      };
      single.wells += wells;
      if (!single.places.includes(place)) single.places.push(place);
      singles.set(key, single);
    }
  }
  const all = [...singles.values()];
  const subjectsInRuns = new Set(
    dilutionRuns(protocol).map(run => normalizeMaterialKey(run.subject))
  );
  const subjectKey = (single: SingleDilution) => normalizeMaterialKey(single.subject);
  for (const single of all) {
    const isShared =
      subjectsInRuns.has(subjectKey(single)) ||
      all.some(other => other !== single && subjectKey(other) === subjectKey(single));
    if (isShared)
      single.name = `${single.subject} ${displayValue(String(single.value), single.unit)}`;
  }
  return all;
}

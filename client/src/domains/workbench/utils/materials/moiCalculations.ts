import {
  lineValueOf,
  type MaterialInstance,
  type MaterialItem,
  type Protocol,
} from '@odysseus/shared-schemas';

import {
  kindIndex,
  nameKey,
  type BoardKind,
  type BoardName,
  type CalculationGap,
  type KindIndex,
  type SolvedBoard,
  type WorkedOutGroup,
} from '../formulas/boardCalculation';
import { formatCount, formatNumber, MOI_NOTATION, readNumber } from '../formulas/quantities';
import { cellCount, countedLinesAt, ratioPartner } from '../plateMap/cellRatios';
import { labwareOf, labwareTypeAt } from '../plateMap/labwareCatalog';
import { wellAmount } from '../plateMap/plateSeries';
import {
  EXTRA,
  MOI,
  TITER,
  TOTAL_NEEDED,
  VOLUME_PER_WELL,
  WELLS,
  perLabwareKind,
  type SampleNoun,
  type Term,
} from '../terms/termList';
import { findTerm } from '../terms/termLookup';
import { GENERAL, joinValueName, lowerLead } from '../values/valueNames';

import { TITER_DEFINITION, fieldUnit, materialValueId } from './materialCatalog';
import { instanceSubjectNames } from './materialInstances';
import { nameWithoutNotes } from './materialLookup';
import { namedTarget } from './plateLinks';

const VOLUME_UNIT = 'µL';
const CELLS = 'cells';
const PICK_CELLS: CalculationGap = { problem: 'Pick the cells this MOI is for' };

interface MoiGroup {
  noun: SampleNoun;
  moi: number;
  cells: number | undefined;
  gap: CalculationGap | undefined;
  wells: number;
}

interface VirusDose {
  material: MaterialItem;
  instance: MaterialInstance | undefined;
  subject: string;
  plateMapId: string;
  groups: Map<string, MoiGroup>;
}

const needsCells = (noun: SampleNoun): CalculationGap => ({
  problem: `Needs cells in these ${lowerLead(perLabwareKind(WELLS, noun).word)}`,
});

function dosesOnPlates(protocol: Protocol, board: SolvedBoard): VirusDose[] {
  const subjectOf = instanceSubjectNames(protocol);
  const doses = new Map<string, VirusDose>();
  for (const plateMap of protocol.plateMaps) {
    for (const key of Object.keys(plateMap.samples)) {
      for (const line of plateMap.lines) {
        const point = wellAmount(plateMap, protocol.series, key, line, board);
        const moi =
          point?.unit === MOI_NOTATION ? (point.unrounded ?? readNumber(point.amount)) : undefined;
        const value =
          moi === undefined ? undefined : lineValueOf(line, plateMap.samples[key]?.[line.id]);
        const target = value && namedTarget(protocol, value, value.text);
        if (moi === undefined || !target) continue;
        const { material, instance } = target;
        const subjectId = (instance ?? material).id;
        const dose = doses.get(subjectId) ?? {
          material,
          instance,
          subject: instance ? subjectOf({ material, instance }) : nameWithoutNotes(material.name),
          plateMapId: plateMap.id,
          groups: new Map<string, MoiGroup>(),
        };
        doses.set(subjectId, dose);
        const noun = labwareOf(labwareTypeAt(plateMap, key)).kind;
        const partner = ratioPartner(plateMap, protocol.series, key, line, board);
        const cells = partner && cellCount(plateMap, protocol.series, key, partner, board);
        const isAmongSeveral = countedLinesAt(plateMap, protocol.series, key, line, board).length;
        const gap =
          cells !== undefined ? undefined : isAmongSeveral ? PICK_CELLS : needsCells(noun);
        const groupKey = `${noun}|${moi}|${cells ?? 'none'}`;
        const group = dose.groups.get(groupKey) ?? { noun, moi, cells, gap, wells: 0 };
        dose.groups.set(groupKey, group);
        group.wells += 1;
      }
    }
  }
  return [...doses.values()];
}

function filledName(kinds: KindIndex, term: Term, owners: readonly string[]) {
  const entry = findTerm(kinds, term, owners);
  return entry && (entry.kind !== 'value' || entry.value.trim()) ? entry.name : undefined;
}

function groupName(subject: string, group: MoiGroup, groups: readonly MoiGroup[]): string {
  const base = joinValueName(subject, perLabwareKind(VOLUME_PER_WELL, group.noun).word);
  const sameNoun = groups.filter(other => other.noun === group.noun);
  if (sameNoun.length === 1) return base;
  const sameMoi = sameNoun.filter(other => other.moi === group.moi);
  const cells = group.cells === undefined ? 'no cells' : `${formatCount(group.cells)} ${CELLS}`;
  return `${base} at ${MOI.word} ${formatNumber(group.moi)}${sameMoi.length > 1 ? `, ${cells}` : ''}`;
}

function doseNames(dose: VirusDose, kinds: KindIndex, takenKeys: Set<string>): BoardName[] {
  const { material, instance, subject } = dose;
  const subjectId = (instance ?? material).id;
  const workedOut: WorkedOutGroup = {
    key: `moi:${subjectId}`,
    subject,
    title: MOI.word,
    settings: { type: 'plateMap', shows: dose.plateMapId },
  };
  const inputs: BoardName[] = [];
  const calculations: BoardName[] = [];

  const ownTiter = instance?.values[TITER_DEFINITION.key]?.trim();
  let titer = instance ? filledName(kinds, TITER, [instance.id]) : undefined;
  if (!titer && instance && ownTiter) {
    titer = joinValueName(subject, TITER.word);
    inputs.push({
      kind: 'value',
      id: materialValueId(subjectId, TITER_DEFINITION.key),
      name: titer,
      value: ownTiter,
      unit: fieldUnit(instance, TITER_DEFINITION),
      workedOut,
      kindOf: { term: TITER.key, owner: subjectId },
    });
  }
  titer ??= filledName(kinds, TITER, [material.id]);
  const titerGap: CalculationGap | undefined = titer
    ? undefined
    : { problem: `Needs ${subject}'s ${lowerLead(TITER.word)} in Materials` };

  const groups = [...dose.groups.values()];
  const volumes = groups.map(group => {
    const name = groupName(subject, group, groups);
    const gap = group.gap ?? titerGap;
    const kindOf: BoardKind | undefined =
      groups.length === 1
        ? { term: VOLUME_PER_WELL.key, noun: group.noun, owner: subjectId }
        : undefined;
    calculations.push({
      kind: 'calculation',
      id: `moi:${subjectId}:${group.noun}:${group.moi}:${group.cells ?? 'none'}`,
      name,
      formula: gap ? '' : `${group.moi} × ${group.cells} ${CELLS} ÷ ${titer}`,
      unit: VOLUME_UNIT,
      workedOut,
      ...gap,
      ...(kindOf && { kindOf }),
    });
    return `${name} × ${group.wells}`;
  });

  const total = joinValueName(subject, TOTAL_NEEDED.word);
  const extra = findTerm(kinds, EXTRA, [subjectId, material.id, GENERAL])?.name;
  const sum = volumes.length > 1 ? `(${volumes.join(' + ')})` : volumes[0];
  calculations.push({
    kind: 'calculation',
    id: `moi:${subjectId}:needed`,
    name: total,
    formula: extra ? `${sum} × (1 + ${extra})` : sum,
    unit: VOLUME_UNIT,
    workedOut,
    kindOf: { term: TOTAL_NEEDED.key, owner: subjectId },
  });

  const isTaken = (entry: BoardName) => takenKeys.has(nameKey(entry.name));
  const takenName = [...inputs, ...calculations].find(isTaken)?.name;
  const names = takenName
    ? calculations
        .filter(entry => !isTaken(entry))
        .map(entry => ({
          ...entry,
          problem: `Rename "${takenName}": the ${MOI.word} for ${subject} needs that name.`,
        }))
    : [...inputs, ...calculations];
  for (const entry of names) takenKeys.add(nameKey(entry.name));
  return names;
}

export function moiCalculationNames(
  protocol: Protocol,
  taken: readonly BoardName[],
  board: SolvedBoard
): BoardName[] {
  const kinds = kindIndex(taken, false);
  const takenKeys = new Set(taken.map(entry => nameKey(entry.name)));
  return dosesOnPlates(protocol, board).flatMap(dose => doseNames(dose, kinds, takenKeys));
}

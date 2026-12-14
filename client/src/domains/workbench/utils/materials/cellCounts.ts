import {
  nameKey,
  takenNameKeys,
  type BoardName,
  type SolvedBoard,
  type WorkedOutGroup,
} from '../formulas/boardCalculation';
import { displayValue, formatNumberIn, readNumber } from '../formulas/quantities';
import { boardKind } from '../terms/savedTerms';
import { termOfName } from '../terms/termLookup';
import { joinValueName } from '../values/valueNames';

import { CELL_COUNT_FIELDS, CELL_TYPES, materialValueId, type CellCount } from './materialCatalog';
import { instanceSubjectNames } from './materialInstances';
import { listedMaterials, nameWithoutNotes } from './materialLookup';
import { platedCells } from './platedCells';

import type { MaterialItem, MaterialInstance, Protocol } from '@odysseus/shared-schemas';

type Operation = '×' | '÷';

interface CountRule {
  target: CellCount;
  from: readonly [CellCount, CellCount];
  operation: Operation;
}

interface CountReading {
  value: number;
  isTyped: boolean;
  rule: CountRule | undefined;
}

interface SolvedCounts {
  readings: ReadonlyMap<CellCount, CountReading>;
  mismatches: ReadonlyMap<CellCount, string>;
}

export interface CountSubject {
  owner: string;
  subject: string;
  material: MaterialItem;
  instance: MaterialInstance | undefined;
  isPlated: boolean;
  dilutionIds: readonly string[];
}

export const CELLS_TO_PREPARE = 'Cells to prepare';
export const CELL_COUNTS = Object.keys(CELL_COUNT_FIELDS) as CellCount[];
const PERCENT = 100;
const MISMATCH_TOLERANCE = 0.02;

const rule = (target: CellCount, a: CellCount, operation: Operation, b: CellCount): CountRule => ({
  target,
  from: [a, b],
  operation,
});

const RULES: readonly CountRule[] = [
  rule('liveConcentration', 'totalConcentration', '×', 'viability'),
  rule('totalConcentration', 'liveConcentration', '÷', 'viability'),
  rule('viability', 'liveConcentration', '÷', 'totalConcentration'),
  rule('liveCells', 'liveConcentration', '×', 'volume'),
  rule('liveConcentration', 'liveCells', '÷', 'volume'),
  rule('volume', 'liveCells', '÷', 'liveConcentration'),
  rule('totalCells', 'totalConcentration', '×', 'volume'),
  rule('totalConcentration', 'totalCells', '÷', 'volume'),
  rule('volume', 'totalCells', '÷', 'totalConcentration'),
  rule('liveCells', 'totalCells', '×', 'viability'),
  rule('totalCells', 'liveCells', '÷', 'viability'),
  rule('viability', 'liveCells', '÷', 'totalCells'),
];

const scaleOf = (count: CellCount) => (count === 'viability' ? PERCENT : 1);
const labelOf = (count: CellCount) => CELL_COUNT_FIELDS[count].label;
const apply = (operation: Operation, a: number, b: number) => (operation === '×' ? a * b : a / b);

export const countNumberText = (count: CellCount, value: number): string =>
  formatNumberIn(value * scaleOf(count), CELL_COUNT_FIELDS[count].unit);

const countText = (count: CellCount, value: number): string =>
  displayValue(countNumberText(count, value), CELL_COUNT_FIELDS[count].unit);

export function solveCounts(values: Readonly<Record<string, string>>): SolvedCounts {
  const readings = new Map<CellCount, CountReading>();
  for (const count of CELL_COUNTS) {
    const typed = readNumber(values[CELL_COUNT_FIELDS[count].key] ?? '');
    if (typed !== undefined) {
      readings.set(count, { value: typed / scaleOf(count), isTyped: true, rule: undefined });
    }
  }
  const mismatches = new Map<CellCount, string>();
  for (const { target, from, operation } of RULES) {
    const [a, b] = from.map(count => readings.get(count));
    const typed = readings.get(target);
    if (operation !== '×' || !typed?.isTyped || !a?.isTyped || !b?.isTyped) continue;
    const expected = apply(operation, a.value, b.value);
    if (Math.abs(expected - typed.value) <= MISMATCH_TOLERANCE * Math.abs(typed.value)) continue;
    mismatches.set(
      target,
      `${labelOf(target)} ≠ ${labelOf(from[0])} × ${labelOf(from[1])}, which gives ${countText(target, expected)}`
    );
  }
  let isGrowing = true;
  while (isGrowing) {
    isGrowing = false;
    for (const each of RULES) {
      const [a, b] = each.from.map(count => readings.get(count));
      if (readings.has(each.target) || !a || !b || (each.operation === '÷' && !b.value)) continue;
      readings.set(each.target, {
        value: apply(each.operation, a.value, b.value),
        isTyped: false,
        rule: each,
      });
      isGrowing = true;
    }
  }
  return { readings, mismatches };
}

export function countWorking(solved: SolvedCounts, count: CellCount): string {
  const reading = solved.readings.get(count);
  if (!reading?.rule) return '';
  const { from, operation } = reading.rule;
  const [a, b] = from.map(each => {
    const input = solved.readings.get(each);
    return input ? countText(each, input.value) : '';
  });
  return `${labelOf(from[0])} ${operation} ${labelOf(from[1])} = ${a} ${operation} ${b}`;
}

export interface WorkedCount {
  text: string;
  working: string;
}

export function workedCountsByKey(
  values: Readonly<Record<string, string>>
): ReadonlyMap<string, WorkedCount> {
  const solved = solveCounts(values);
  return new Map(
    CELL_COUNTS.flatMap(count => {
      const reading = solved.readings.get(count);
      return reading?.rule
        ? [
            [
              CELL_COUNT_FIELDS[count].key,
              { text: countNumberText(count, reading.value), working: countWorking(solved, count) },
            ] as const,
          ]
        : [];
    })
  );
}

export const countValues = (subject: CountSubject): Readonly<Record<string, string>> =>
  subject.instance?.values ?? subject.material.values;

type CellSubject = Pick<CountSubject, 'material' | 'instance'>;

const cellSubjectId = ({ material, instance }: CellSubject) => instance?.id ?? material.id;

export const countId = (subject: CellSubject, count: CellCount): string =>
  materialValueId(cellSubjectId(subject), CELL_COUNT_FIELDS[count].key);

export const countName = (subject: CountSubject, count: CellCount): string =>
  joinValueName(subject.owner, labelOf(count));

export const cellPartId = (subject: CellSubject, part: string): string =>
  `cells:${cellSubjectId(subject)}:${part}`;

export function countSubjects(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard
): CountSubject[] {
  const plated = platedCells(protocol, board);
  const platedBySubject = new Map(plated.map(entry => [nameKey(entry.subject), entry]));
  const platedMaterials = new Set(plated.map(entry => entry.material.id));
  const subjectNameOf = instanceSubjectNames(protocol);
  return listedMaterials(protocol)
    .filter(material => CELL_TYPES.includes(material.type) || platedMaterials.has(material.id))
    .flatMap(material => {
      const instances = (material.instances?.rows ?? []).filter(instance => instance.name.trim());
      const subjects = instances.length
        ? instances.map(instance => {
            const name = subjectNameOf({ material, instance });
            return { owner: name, subject: name, instance };
          })
        : [
            {
              owner: material.name.trim(),
              subject: nameWithoutNotes(material.name),
              instance: undefined,
            },
          ];
      return subjects.map(each => ({
        ...each,
        material,
        isPlated: platedBySubject.has(nameKey(each.subject)),
        dilutionIds: platedBySubject.get(nameKey(each.subject))?.dilutionIds ?? [],
      }));
    });
}

export function cellCountNames(
  subjects: readonly CountSubject[],
  taken: readonly BoardName[]
): BoardName[] {
  const takenKeys = takenNameKeys(taken);
  return subjects.flatMap(subject => {
    const values = countValues(subject);
    const { readings } = solveCounts(values);
    const workedOut: WorkedOutGroup | undefined = subject.isPlated
      ? {
          key: cellPartId(subject, 'group'),
          subject: subject.subject,
          title: CELLS_TO_PREPARE,
          settings: { type: 'materials' },
        }
      : undefined;
    return CELL_COUNTS.flatMap((count): BoardName[] => {
      const reading = readings.get(count);
      const name = countName(subject, count);
      if (!reading || (reading.rule && takenKeys.has(nameKey(name)))) return [];
      const id = countId(subject, count);
      const { key, unit } = CELL_COUNT_FIELDS[count];
      const kindOf = boardKind(termOfName(labelOf(count), unit), cellSubjectId(subject));
      if (!reading.rule) {
        return [{ kind: 'value', id, name, value: values[key] ?? '', unit, kindOf }];
      }
      const [a, b] = reading.rule.from.map(each => countName(subject, each));
      return [
        {
          kind: 'calculation',
          id,
          name,
          formula: `${a} ${reading.rule.operation} ${b}`,
          unit,
          isIntermediate: true,
          kindOf,
          ...(workedOut && { workedOut }),
        },
      ];
    });
  });
}

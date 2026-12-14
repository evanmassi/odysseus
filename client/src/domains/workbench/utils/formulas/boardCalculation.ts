import { unitScale } from '@odysseus/shared-schemas';

import {
  FormulaError,
  parseFormula,
  type FormulaFunction,
  type FormulaNode,
  type Operator,
} from './formulaParser';
import {
  autoFormat,
  combineDimensions,
  describeDimension,
  dimensionKey,
  formatNumberIn,
  formatQuantityIn,
  isSameDimension,
  quantityOf,
  workingValue,
  type FormattedQuantity,
  type Quantity,
} from './quantities';

import type { NameReference } from './nameReferences';
import type { WorkingNode } from './workingTree';
import type { CardTarget } from '../cards/createCard';
import type { SampleNoun } from '../terms/termList';

export interface WorkedOutGroup {
  key: string;
  subject: string;
  title: string;
  settings: CardTarget;
}

export interface BoardKind {
  term: string;
  noun?: SampleNoun;
  owner: string;
}

export interface TableCell {
  row: string;
  rowLabel: string;
  rowNote?: string;
  isTotal?: boolean;
  column: string;
}

interface NameOrigin {
  origin?: CardTarget;
  workedOut?: WorkedOutGroup;
  kindOf?: BoardKind;
}

export type BoardName = NameOrigin &
  (
    | {
        kind: 'value';
        id: string;
        name: string;
        value: string;
        unit: string;
        isSetAside?: boolean;
        isInherited?: boolean;
      }
    | { kind: 'count'; id: string; name: string; count: number }
    | {
        kind: 'item';
        id: string;
        name: string;
        shownName?: string;
        groupTitle: string;
        hint: string;
        label: string;
        isSetAside?: boolean;
      }
    | {
        kind: 'calculation';
        id: string;
        name: string;
        formula: string;
        unit: string;
        problem?: string;
        need?: string;
        isIntermediate?: boolean;
        problemIfNegative?: string;
        isVolume?: boolean;
        tableCell?: TableCell;
      }
  );

export type CalculationName = Extract<BoardName, { kind: 'calculation' }>;

export const kindKey = ({ term, noun, owner }: BoardKind): string =>
  `${owner}|${term}|${noun ?? ''}`;

export interface KindIndex {
  byKind: ReadonlyMap<string, BoardName>;
}

const isNamedByScientist = (entry: BoardName) =>
  entry.origin?.type === 'values' || entry.origin?.type === 'calculations';

function doubledKindIds(entries: readonly BoardName[]): ReadonlySet<string> {
  const byKind = new Map<string, string[]>();
  for (const entry of entries) {
    if (!entry.kindOf || !isNamedByScientist(entry) || !nameKey(entry.name)) continue;
    const key = kindKey(entry.kindOf);
    byKind.set(key, [...(byKind.get(key) ?? []), entry.id]);
  }
  return new Set([...byKind.values()].filter(ids => ids.length > 1).flat());
}

export function kindIndex(entries: readonly BoardName[], isFirstKept: boolean): KindIndex {
  const doubled = doubledKindIds(entries);
  const waiting = new Set(
    entries.flatMap(entry => (entry.kindOf && doubled.has(entry.id) ? [kindKey(entry.kindOf)] : []))
  );
  const byKind = new Map<string, BoardName>();
  for (const entry of entries) {
    if (!entry.kindOf || !nameKey(entry.name)) continue;
    const key = kindKey(entry.kindOf);
    if (waiting.has(key)) continue;
    if (!isFirstKept || !byKind.has(key)) byKind.set(key, { ...entry, name: entry.name.trim() });
  }
  return { byKind };
}

export interface CalculationGap {
  problem: string;
  need?: string;
}

export type CalculationResult =
  | { status: 'empty'; message: string }
  | {
      status: 'error';
      message: string;
      missingName?: string;
      blankId?: string;
      isCycle?: boolean;
      isWaiting?: boolean;
    }
  | {
      status: 'ok';
      quantity: Quantity;
      working: WorkingNode;
      showsWorking: boolean;
      output: FormattedQuantity;
    };

export interface SolvedBoard {
  names: ReadonlyMap<string, BoardName>;
  kinds: KindIndex;
  ids: ReadonlyMap<string, BoardName>;
  takenNameIds: ReadonlySet<string>;
  takenKindIds: ReadonlySet<string>;
  results: ReadonlyMap<string, CalculationResult>;
}

interface Evaluated {
  quantity: Quantity;
  working: WorkingNode;
}

const FLOAT_TOLERANCE = 1e-9;

// PITFALL: floating point lands just off a step (35 µL ÷ 5 µL = 7.0000000001, 0.35 ÷ 0.1 = 3.4999999999999996), which a plain ceil or round tips the wrong way.
const ROUNDING: Record<Exclude<FormulaFunction, 'at least'>, (value: number) => number> = {
  'round up': value => Math.ceil(value - FLOAT_TOLERANCE),
  'round down': value => Math.floor(value + FLOAT_TOLERANCE),
  round: value => Math.round(value + FLOAT_TOLERANCE),
};

const ROUNDABLE_WITHOUT_STEP = new Set(['', 'count:1']);

const VOLUME = unitScale('mL')?.dimension ?? {};

const isSameMagnitude = (a: number, b: number) =>
  Math.abs(a - b) <= FLOAT_TOLERANCE * Math.max(Math.abs(a), Math.abs(b));

export const nameKey = (name: string): string => name.trim().toLowerCase();

const isBlank = (entry: BoardName): boolean => entry.kind === 'value' && !entry.value.trim();

export const takenNameKeys = (entries: readonly BoardName[]): Set<string> =>
  new Set(entries.filter(entry => !isBlank(entry)).map(entry => nameKey(entry.name)));

export function findReferenced(
  board: Pick<SolvedBoard, 'names' | 'ids'>,
  reference: NameReference
): BoardName | undefined {
  const linked = reference.id === undefined ? undefined : board.ids.get(reference.id);
  if (linked && !isBlank(linked)) return linked;
  return board.names.get(nameKey((linked ?? reference).name)) ?? linked;
}

export function quantityOfName(board: SolvedBoard, entry: BoardName): Quantity | undefined {
  if (entry.kind === 'value') return quantityOf(entry.value, entry.unit);
  if (entry.kind !== 'calculation') return undefined;
  const result = board.results.get(entry.id);
  return result?.status === 'ok' ? result.quantity : undefined;
}

export function calculateBoard(entries: readonly BoardName[]): SolvedBoard {
  const names = new Map<string, BoardName>();
  const takenNameIds = new Set<string>();
  const ids = new Map(entries.map(entry => [entry.id, entry]));
  for (const entry of entries) {
    const key = nameKey(entry.name);
    if (!key) continue;
    const earlier = names.get(key);
    const isNameFree = !earlier || (isBlank(earlier) && !isBlank(entry));
    if (isNameFree) names.set(key, { ...entry, name: entry.name.trim() });
    else takenNameIds.add(entry.id);
  }
  const calculations = entries.filter(
    (entry): entry is CalculationName => entry.kind === 'calculation'
  );
  const knownNames = [...names.values()].map(entry => entry.name);
  const results = new Map<string, CalculationResult>();
  const inProgress: string[] = [];

  const resolve = (reference: NameReference): Evaluated => {
    const entry = findReferenced({ names, ids }, reference);
    const { name } = reference;
    if (!entry)
      throw new FormulaError(
        reference.id === undefined
          ? `'${name}' isn't a value or calculation on this board`
          : `${name} was removed`,
        { missingName: name }
      );
    if (entry.kind === 'value') {
      const quantity = quantityOf(entry.value, entry.unit);
      if (!quantity) {
        throw new FormulaError(`${entry.name} has no number yet`, { blankId: entry.id });
      }
      const text = workingValue(entry.value, entry.unit);
      return {
        quantity,
        working: {
          kind: 'ref',
          id: entry.id,
          name: entry.name,
          text,
          source: 'value',
          isSetAside: !!entry.isSetAside,
        },
      };
    }
    if (entry.kind === 'count') {
      return {
        quantity: { magnitude: entry.count, dimension: {} },
        working: {
          kind: 'ref',
          id: entry.id,
          name: entry.name,
          text: String(entry.count),
          source: 'count',
          isSetAside: false,
        },
      };
    }
    if (entry.kind === 'item') {
      const hint = entry.hint ? ` Use one of its numbers, like ${entry.hint}.` : '';
      throw new FormulaError(`${entry.name} is in ${entry.groupTitle}, not a number.${hint}`);
    }
    const result = evaluate(entry);
    if (result.status !== 'ok') {
      const isCycle = result.status === 'error' && result.isCycle;
      throw new FormulaError(
        isCycle ? result.message : `Needs ${entry.name}, which can't be worked out yet`,
        { isCycle, isWaiting: !isCycle }
      );
    }
    return {
      quantity: result.quantity,
      working: {
        kind: 'ref',
        id: entry.id,
        name: entry.name,
        text: result.output.text,
        source: 'calculation',
        isSetAside: false,
      },
    };
  };

  const run = (node: FormulaNode): Evaluated => {
    switch (node.kind) {
      case 'number': {
        const scale = unitScale(node.unit) ?? { factor: 1, dimension: {} };
        const text = formatNumberIn(node.value, node.unit) + (node.unit ? ` ${node.unit}` : '');
        return {
          quantity: { magnitude: node.value * scale.factor, dimension: scale.dimension },
          working: { kind: 'literal', text },
        };
      }
      case 'ref':
        return resolve(node);
      case 'group': {
        const inner = run(node.inner);
        return { quantity: inner.quantity, working: { kind: 'group', inner: inner.working } };
      }
      case 'negate': {
        const operand = run(node.operand);
        return {
          quantity: {
            magnitude: -operand.quantity.magnitude,
            dimension: operand.quantity.dimension,
          },
          working: { kind: 'negate', operand: operand.working },
        };
      }
      case 'call':
        return runCall(node.name, node.args.map(run));
      case 'binary':
        return runBinary(node.operator, run(node.left), run(node.right));
    }
  };

  const runCall = (name: FormulaFunction, [value, step]: Evaluated[]): Evaluated => {
    const { dimension } = value.quantity;
    const called = (magnitude: number): Evaluated => ({
      quantity: { magnitude, dimension },
      working: {
        kind: 'call',
        name,
        args: step ? [value.working, step.working] : [value.working],
        before: autoFormat(value.quantity),
        isChanged: !isSameMagnitude(magnitude, value.quantity.magnitude),
      },
    });
    if (step && !isSameDimension(dimension, step.quantity.dimension)) {
      throw new FormulaError(
        name === 'at least'
          ? `at least needs two of the same kind, not a ${describeDimension(dimension)} and a ${describeDimension(step.quantity.dimension)}`
          : `What to round to has to be a ${describeDimension(dimension)} too, not a ${describeDimension(step.quantity.dimension)}`
      );
    }
    if (name === 'at least') {
      return called(Math.max(value.quantity.magnitude, step.quantity.magnitude));
    }
    if (!step && !ROUNDABLE_WITHOUT_STEP.has(dimensionKey(dimension))) {
      throw new FormulaError(
        `To ${name} a ${describeDimension(dimension)}, give what to round to: ${name}(…, 5 mL)`
      );
    }
    if (step && step.quantity.magnitude <= 0) {
      throw new FormulaError(`What ${name} rounds to has to be more than zero`);
    }
    const round = ROUNDING[name];
    return called(
      step
        ? round(value.quantity.magnitude / step.quantity.magnitude) * step.quantity.magnitude
        : round(value.quantity.magnitude)
    );
  };

  const runBinary = (operator: Operator, left: Evaluated, right: Evaluated): Evaluated => {
    const working: WorkingNode = {
      kind: 'binary',
      operator,
      left: left.working,
      right: right.working,
    };
    const a = left.quantity;
    const b = right.quantity;
    if (operator === '+' || operator === '-') {
      if (!isSameDimension(a.dimension, b.dimension)) {
        throw new FormulaError(
          operator === '+'
            ? `Can't add a ${describeDimension(b.dimension)} to a ${describeDimension(a.dimension)}`
            : `Can't subtract a ${describeDimension(b.dimension)} from a ${describeDimension(a.dimension)}`
        );
      }
      const magnitude = operator === '+' ? a.magnitude + b.magnitude : a.magnitude - b.magnitude;
      // PITFALL: 120 µL − 120 µL reached along two routes can come out as −1e-20, which reads as a stock too weak to use.
      const isCancelled = isSameMagnitude(
        a.magnitude,
        operator === '+' ? -b.magnitude : b.magnitude
      );
      return {
        quantity: { magnitude: isCancelled ? 0 : magnitude, dimension: a.dimension },
        working,
      };
    }
    if (operator === '/' && b.magnitude === 0) throw new FormulaError('Divides by zero');
    return {
      quantity: {
        magnitude: operator === '*' ? a.magnitude * b.magnitude : a.magnitude / b.magnitude,
        dimension: combineDimensions(a.dimension, b.dimension, operator === '*' ? 1 : -1),
      },
      working,
    };
  };

  const evaluate = (calculation: CalculationName): CalculationResult => {
    const known = results.get(calculation.id);
    if (known) return known;
    if (inProgress.includes(calculation.id)) {
      const path = inProgress
        .slice(inProgress.indexOf(calculation.id))
        .map(id => calculations.find(other => other.id === id)?.name.trim() ?? '');
      throw new FormulaError(
        `Goes in a circle: ${[...path, calculation.name.trim()].join(' → ')}`,
        {
          isCycle: true,
        }
      );
    }
    inProgress.push(calculation.id);
    let result: CalculationResult;
    try {
      if (takenNameIds.has(calculation.id)) {
        throw new FormulaError(`${calculation.name.trim()} is already used`);
      }
      if (calculation.problem) {
        throw new FormulaError(
          calculation.problem,
          calculation.need ? { missingName: calculation.need } : {}
        );
      }
      if (!calculation.formula.trim()) {
        result = { status: 'empty', message: 'Type a formula using the names on this board' };
      } else {
        const tree = parseFormula(calculation.formula, knownNames);
        const { quantity, working } = run(tree);
        if (calculation.problemIfNegative && quantity.magnitude < 0) {
          throw new FormulaError(calculation.problemIfNegative);
        }
        if (calculation.isVolume && !isSameDimension(quantity.dimension, VOLUME)) {
          throw new FormulaError(
            `Works out to a ${describeDimension(quantity.dimension)} (${autoFormat(quantity)}), not a volume`
          );
        }
        result = {
          status: 'ok',
          quantity,
          working,
          showsWorking: tree.kind !== 'number' && tree.kind !== 'ref',
          output: formatQuantityIn(quantity, calculation.unit),
        };
      }
    } catch (error) {
      if (!(error instanceof FormulaError)) throw error;
      result = { status: 'error', message: error.message, ...error.detail };
    }
    inProgress.pop();
    results.set(calculation.id, result);
    return result;
  };

  calculations.forEach(evaluate);
  return {
    names,
    kinds: kindIndex(entries, true),
    ids,
    takenNameIds,
    takenKindIds: doubledKindIds(entries),
    results,
  };
}

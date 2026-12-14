import { unitScale, type MaterialItem, type Protocol } from '@odysseus/shared-schemas';

import {
  quantityOfName,
  type BoardName,
  type KindIndex,
  type SolvedBoard,
} from '../formulas/boardCalculation';
import {
  dimensionKey,
  formatQuantityIn,
  PAIR_NOTATION,
  RATIO_NOTATION,
  readableAmount,
  readNumber,
} from '../formulas/quantities';
import {
  CELLS_PER_ML,
  cellStock,
  isCellConcentration,
  MISSING_CELL_STOCK,
} from '../materials/cellStock';
import { CELL_TYPES, fieldUnit, materialFields } from '../materials/materialCatalog';
import { isTherapeuticAntibodyName } from '../materials/materialGuesser';
import { displayNameOf } from '../materials/materialLookup';
import { namedTarget } from '../materials/plateLinks';
import { isCellCountUnit, seriesPartnerCells, type PartnerCells } from '../plateMap/cellRatios';
import { MOLECULAR_WEIGHT, STOCK_CONCENTRATION, TOP_CONCENTRATION } from '../terms/termList';
import { lowerLead } from '../values/valueNames';

import type { DilutionRun } from './dilutionRuns';

export const STOCK_FIELD = 'stock-concentration';
export const WEIGHT_FIELD = 'molecular-weight';

export type StockReading =
  | { kind: 'undiluted' }
  | { kind: 'ready'; unit: string; shown: string; material: string }
  | { kind: 'ask'; need: 'stock' | 'weight'; unit: string; issue: string }
  | { kind: 'problem'; issue: string };

const MOLAR = dimensionKey({ amount: 1, volume: -1 });
export const MASS_CONCENTRATION = dimensionKey({ mass: 1, volume: -1 });
const MOLAR_MASS = dimensionKey({ mass: 1, amount: -1 });
const LARGE_MOLECULE_TYPE = /protein|antibod|isotype/i;

function materialNumber(item: MaterialItem, key: string) {
  const value = readNumber(item.values[key] ?? '');
  if (value === undefined) return undefined;
  const definition = materialFields(item).find(candidate => candidate.key === key);
  return { value, unit: definition ? fieldUnit(item, definition) : (item.units[key] ?? '') };
}

type ConversionProblem = { needsWeight: true } | { error: string };

function conversionProblem(
  from: string,
  to: string,
  hasWeight: boolean
): ConversionProblem | undefined {
  if (from === to) return undefined;
  const source = unitScale(from);
  const target = unitScale(to);
  if (!source || !target) {
    return { error: `${from || 'a plain number'} cannot become ${to || 'a plain number'}` };
  }
  const sourceKind = dimensionKey(source.dimension);
  const targetKind = dimensionKey(target.dimension);
  if (sourceKind === targetKind) return undefined;
  const crossesMassAndMolar =
    new Set([sourceKind, targetKind, MOLAR, MASS_CONCENTRATION]).size === 2;
  if (!crossesMassAndMolar) return { error: `the stock is in ${from} and the series in ${to}` };
  return hasWeight ? undefined : { needsWeight: true };
}

const isLargeMolecule = (item: MaterialItem) =>
  item.group === 'ab' ||
  LARGE_MOLECULE_TYPE.test(item.type) ||
  isTherapeuticAntibodyName(item.name);

export function runMaterial(
  protocol: Pick<Protocol, 'materials'>,
  run: Pick<DilutionRun, 'links' | 'subject'>
): MaterialItem | undefined {
  const target = namedTarget(protocol, run, run.subject);
  return target && !target.instance ? target.material : undefined;
}

export const isCellsPerWell = (unit: string): boolean =>
  unit === PAIR_NOTATION || isCellCountUnit(unit);

const ONE_CELL: PartnerCells = { cells: 1 };

export const cellsPerTopUnit = (
  protocol: Pick<Protocol, 'plateMaps' | 'series'>,
  run: Pick<DilutionRun, 'key'>,
  topUnit: string,
  board: SolvedBoard
): PartnerCells =>
  topUnit === PAIR_NOTATION ? seriesPartnerCells(protocol, run.key, board) : ONE_CELL;

type CellStockSource = { entry: BoardName; material: MaterialItem } | { issue: string };

export function cellStockSource(
  protocol: Pick<Protocol, 'materials'>,
  run: Pick<DilutionRun, 'links' | 'subject'>,
  topUnit: string,
  kinds: KindIndex
): CellStockSource | undefined {
  const target = namedTarget(protocol, run, run.subject);
  if (!target) return undefined;
  const isCells = CELL_TYPES.includes(target.material.type);
  if (!isCellsPerWell(topUnit) && !(isCells && isCellConcentration(topUnit))) return undefined;
  const entry = cellStock(kinds, target);
  if (entry) return { entry, material: target.material };
  return isCells ? { issue: MISSING_CELL_STOCK.problem } : undefined;
}

export function runStock(
  protocol: Pick<Protocol, 'materials'>,
  run: Pick<DilutionRun, 'links' | 'subject'>,
  topUnit: string,
  board: SolvedBoard
): StockReading {
  const cells = cellStockSource(protocol, run, topUnit, board.kinds);
  if (!cells) return materialStock(protocol, run, topUnit);
  if ('issue' in cells) return { kind: 'problem', issue: cells.issue };
  const quantity = quantityOfName(board, cells.entry);
  return {
    kind: 'ready',
    unit: CELLS_PER_ML,
    shown: quantity ? formatQuantityIn(quantity, CELLS_PER_ML).text : '?',
    material: displayNameOf(cells.material),
  };
}

export const materialStock = (
  protocol: Pick<Protocol, 'materials'>,
  run: Pick<DilutionRun, 'links' | 'subject'>,
  topUnit: string
): StockReading =>
  stockFor(
    runMaterial(protocol, run),
    run.subject,
    isCellsPerWell(topUnit) ? CELLS_PER_ML : topUnit,
    topUnit === RATIO_NOTATION
  );

export function stockFor(
  material: MaterialItem | undefined,
  subject: string,
  seriesUnit: string,
  isRatio: boolean
): StockReading {
  if (isRatio) return { kind: 'undiluted' };
  const stock = material && materialNumber(material, STOCK_FIELD);
  if (!material || !stock) {
    return {
      kind: 'ask',
      need: 'stock',
      unit: seriesUnit,
      issue: material
        ? `${displayNameOf(material)} has no ${lowerLead(STOCK_CONCENTRATION.word)} yet.`
        : `${subject || 'This treatment'} is not in Materials yet.`,
    };
  }
  const shown = readableAmount(String(stock.value), stock.unit);
  if (!seriesUnit) {
    return {
      kind: 'problem',
      issue: `The ${lowerLead(TOP_CONCENTRATION.word)} has no unit. Add one so it can be made from the ${shown} stock.`,
    };
  }
  if (!stock.unit) {
    return {
      kind: 'problem',
      issue: `${displayNameOf(material)}'s ${lowerLead(STOCK_CONCENTRATION.word)} has no unit. Add one in Materials.`,
    };
  }
  const weight = materialNumber(material, WEIGHT_FIELD);
  const weightScale = weight && unitScale(weight.unit);
  const hasWeight =
    !!weight?.value && !!weightScale && dimensionKey(weightScale.dimension) === MOLAR_MASS;
  const problem = conversionProblem(stock.unit, seriesUnit, hasWeight);
  if (problem && 'needsWeight' in problem) {
    const isLarge = isLargeMolecule(material);
    return {
      kind: 'ask',
      need: 'weight',
      unit: isLarge ? 'kDa' : 'g/mol',
      issue: `Its stock is ${shown}, so turning it into ${seriesUnit} needs an ${MOLECULAR_WEIGHT.word}${isLarge ? ' (about 150 kDa for an IgG)' : ''}.`,
    };
  }
  if (problem) {
    return {
      kind: 'problem',
      issue: `This series cannot be made from the stock: ${problem.error}.`,
    };
  }
  return {
    kind: 'ready',
    unit: stock.unit,
    shown,
    material: displayNameOf(material),
  };
}

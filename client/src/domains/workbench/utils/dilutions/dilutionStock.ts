import { unitScale, type MaterialItem, type Protocol } from '@odysseus/shared-schemas';

import { dimensionKey, readableAmount, readNumber } from '../formulas/quantities';
import { fieldUnit, materialFields } from '../materials/materialCatalog';
import { isTherapeuticAntibodyName } from '../materials/materialGuesser';
import { displayNameOf } from '../materials/materialLookup';
import { namedTarget } from '../materials/plateLinks';
import { MOLECULAR_WEIGHT, STOCK_CONCENTRATION, TOP_CONCENTRATION } from '../terms/termList';
import { lowerLead } from '../values/valueNames';

import type { DilutionRun } from './dilutionRuns';

export const STOCK_FIELD = 'stock-concentration';
export const WEIGHT_FIELD = 'molecular-weight';

export type StockReading =
  | { kind: 'undiluted' }
  | { kind: 'ready'; inSeriesUnit: number; unit: string; shown: string; material: string }
  | { kind: 'ask'; need: 'stock' | 'weight'; unit: string; issue: string }
  | { kind: 'problem'; issue: string };

const MOLAR = dimensionKey({ amount: 1, volume: -1 });
const MASS_CONCENTRATION = dimensionKey({ mass: 1, volume: -1 });
const MOLAR_MASS = dimensionKey({ mass: 1, amount: -1 });
const LARGE_MOLECULE_TYPE = /protein|antibod|isotype/i;

function materialNumber(item: MaterialItem, key: string) {
  const value = readNumber(item.values[key] ?? '');
  if (value === undefined) return undefined;
  const definition = materialFields(item).find(candidate => candidate.key === key);
  return { value, unit: definition ? fieldUnit(item, definition) : (item.units[key] ?? '') };
}

type Conversion = { value: number } | { needsWeight: true } | { error: string };

function convertConcentration(
  value: number,
  from: string,
  to: string,
  gramsPerMol: number
): Conversion {
  if (from === to) return { value };
  const source = unitScale(from);
  const target = unitScale(to);
  if (!source || !target) {
    return { error: `${from || 'a plain number'} cannot become ${to || 'a plain number'}` };
  }
  const sourceKind = dimensionKey(source.dimension);
  const targetKind = dimensionKey(target.dimension);
  if (sourceKind === targetKind) return { value: (value * source.factor) / target.factor };
  const crossesMassAndMolar =
    new Set([sourceKind, targetKind, MOLAR, MASS_CONCENTRATION]).size === 2;
  if (!crossesMassAndMolar) return { error: `the stock is in ${from} and the series in ${to}` };
  if (!gramsPerMol) return { needsWeight: true };
  const base = value * source.factor;
  return {
    value:
      (sourceKind === MASS_CONCENTRATION ? base / gramsPerMol : base * gramsPerMol) / target.factor,
  };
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
  const gramsPerMol =
    weight && weightScale && dimensionKey(weightScale.dimension) === MOLAR_MASS
      ? weight.value * weightScale.factor
      : 0;
  const conversion = convertConcentration(stock.value, stock.unit, seriesUnit, gramsPerMol);
  if ('needsWeight' in conversion) {
    const isLarge = isLargeMolecule(material);
    return {
      kind: 'ask',
      need: 'weight',
      unit: isLarge ? 'kDa' : 'g/mol',
      issue: `Its stock is ${shown}, so turning it into ${seriesUnit} needs an ${MOLECULAR_WEIGHT.word}${isLarge ? ' (about 150 kDa for an IgG)' : ''}.`,
    };
  }
  if ('error' in conversion) {
    return {
      kind: 'problem',
      issue: `This series cannot be made from the stock: ${conversion.error}.`,
    };
  }
  return {
    kind: 'ready',
    inSeriesUnit: conversion.value,
    unit: stock.unit,
    shown,
    material: displayNameOf(material),
  };
}

import { unitScale, type Protocol } from '@odysseus/shared-schemas';

import { quantityOfName, type BoardName, type SolvedBoard } from '../formulas/boardCalculation';
import { readReference } from '../formulas/nameReferences';
import {
  formatNumber,
  formatNumberIn,
  formatQuantityIn,
  formatRatio,
  numbersInText,
  PAIR_NOTATION,
  RATIO_NOTATION,
  readableAmount,
  shortNumber,
} from '../formulas/quantities';
import { CELLS_PER_ML } from '../materials/cellStock';
import { displayNameOf } from '../materials/materialLookup';
import { linkOwner, linkOwners } from '../materials/plateLinks';
import { seriesDilutionFactor, seriesTop } from '../plateMap/plateSeries';
import {
  CELLS_PER_WELL,
  DILUTION_FACTOR,
  DILUTION_VOLUME_PER_WELL,
  EXTRA,
  FINAL_CONCENTRATION,
  PLATING_CONCENTRATION,
  POINTS,
  REPLICATES,
  ROUND_TO,
  TOP_POSITION,
  TOTAL_WELL_VOLUME,
  VOLUME_PER_WELL,
  WORKING_CONCENTRATION,
  type Term,
} from '../terms/termList';
import { findTerm } from '../terms/termLookup';
import { GENERAL, lowerLead } from '../values/valueNames';
import { settingOf, type Setting } from '../values/valueSettings';

import {
  DILUTION_FACTOR_TOO_SMALL,
  ownPrepValueName,
  prepLineId,
  roundToOf,
  roundToShown,
  SHARED_PREP_VALUES,
  sharedPrepSource,
  STOCK_TOO_WEAK,
  type PrepLine,
  type SharedPrepKey,
} from './dilutionCalculations';
import { diluentChoice } from './dilutionDiluents';
import { cellsPerTopUnit, isCellsPerWell, runStock, type StockReading } from './dilutionStock';
import { dialNumber, pipetteFor, type PipetteUse } from './pipettes';
import { plateCounts, runCounts, seriesTopWord } from './seriesNumbers';

import type { DilutionRun } from './dilutionRuns';

interface PrepPoint {
  point: number;
  wells: number;
  volume: string;
  level: number;
  final: string;
  cellsPerWell?: string;
  workingConc: string;
}

interface PrepWarning {
  line: PrepLine;
  text: string;
}

export type SeriesPrepKey = Exclude<SharedPrepKey, 'totalWellVolume'>;

const SERIES_PREP_KEYS: readonly SeriesPrepKey[] = ['volumePerWell', 'extra'];

export interface SharedPrepField extends Setting {
  key: SeriesPrepKey;
  inherited: string;
}

interface SeriesRoundTo {
  own: string;
  inherited: string;
}

interface PrepBase {
  isCellsPerWell: boolean;
  roundTo: SeriesRoundTo;
  shared: Record<SeriesPrepKey, SharedPrepField>;
  summary: string;
}

export type DilutionPrep =
  | (PrepBase & { kind: 'problem'; problem: string })
  | (PrepBase & {
      kind: 'ready';
      strength?: string;
      finalLabel: string;
      workingLabel: string;
      points: PrepPoint[];
      platePoints: number | undefined;
      isUneven: boolean;
      transferText: string;
      stockText: string | undefined;
      stockShown: string | undefined;
      stock: StockReading;
      notes: Array<[label: string, value: string]>;
      warnings: PrepWarning[];
    });

const MICROLITER = unitScale('µL')?.factor ?? 1;

const MICROLITERS_PER_MILLILITER = 1000;

const RATIO_LABEL = 'Ratio';

const microliters = (volume: number) => readableAmount(String(volume), 'µL');
const dialed = (use: PipetteUse, volume: number) =>
  volume >= MICROLITERS_PER_MILLILITER
    ? microliters(volume)
    : `${dialNumber(pipetteFor(use, volume), volume)} µL`;

type LineAnswer = { magnitude: number } | { problem: string };

function answerOf(board: SolvedBoard, id: string): LineAnswer {
  const result = board.results.get(id);
  if (result?.status !== 'ok') {
    return {
      problem: result?.message ?? 'Name this treatment in its wells to work out its prep.',
    };
  }
  return result.output.error
    ? { problem: result.output.error }
    : { magnitude: result.quantity.magnitude };
}

const lineAnswer = (board: SolvedBoard, run: DilutionRun, line: PrepLine) =>
  answerOf(board, prepLineId(run, line));

const inMicroliters = (answer: LineAnswer) =>
  'magnitude' in answer ? answer.magnitude / MICROLITER : undefined;

function numberIn(board: SolvedBoard, entry: BoardName, unit: string): string {
  if (entry.kind === 'value' && entry.unit === unit) return entry.value;
  const quantity = quantityOfName(board, entry);
  if (!quantity) return entry.kind === 'calculation' ? '?' : '';
  const { text } = formatQuantityIn(quantity, unit);
  return numbersInText(text)[0]?.text ?? text;
}

function sharedPrepField(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard,
  run: DilutionRun,
  key: SeriesPrepKey
): SharedPrepField {
  const owners = linkOwners(protocol, run, run.subject);
  const { term, unit } = SHARED_PREP_VALUES[key];
  const own = findTerm(board.kinds, term, [linkOwner(protocol, run, run.subject)]);
  const found = sharedPrepSource(board.kinds, owners, key)?.entry;
  return {
    key,
    inherited: found && found !== own ? numberIn(board, found, unit) : '',
    ...settingOf(protocol, board, own, { name: ownPrepValueName(run.subject, key), unit }),
  };
}

export type DilutionDefaultKey = SharedPrepKey | 'roundTo';

export interface DilutionDefault extends Setting {
  key: DilutionDefaultKey;
  label: string;
}

const DILUTION_DEFAULTS: ReadonlyArray<{ key: DilutionDefaultKey; term: Term; label: string }> = [
  { key: 'totalWellVolume', term: TOTAL_WELL_VOLUME, label: TOTAL_WELL_VOLUME.word },
  { key: 'volumePerWell', term: DILUTION_VOLUME_PER_WELL, label: VOLUME_PER_WELL.word },
  { key: 'extra', term: EXTRA, label: EXTRA.word },
  { key: 'roundTo', term: ROUND_TO, label: ROUND_TO.word },
];

const DEFAULT_UNITS: Readonly<Record<DilutionDefaultKey, string>> = {
  totalWellVolume: 'µL',
  volumePerWell: 'µL',
  extra: '%',
  roundTo: 'µL',
};

export function dilutionDefaults(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard
): DilutionDefault[] {
  return DILUTION_DEFAULTS.map(({ key, term, label }) => ({
    key,
    label,
    ...settingOf(protocol, board, findTerm(board.kinds, term, [GENERAL]), {
      name: term.word,
      unit: DEFAULT_UNITS[key],
    }),
  }));
}

function sharedMicroliters(
  protocol: Pick<Protocol, 'materials'>,
  board: SolvedBoard,
  run: DilutionRun,
  key: SharedPrepKey
) {
  const entry = sharedPrepSource(board.kinds, linkOwners(protocol, run, run.subject), key)?.entry;
  const quantity = entry && quantityOfName(board, entry);
  return quantity && quantity.magnitude / MICROLITER;
}

export function dilutionPrep(
  run: DilutionRun,
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard,
  chosenDiluent: string
): DilutionPrep {
  const roundToSetting = roundToOf(board.kinds, run);
  const dilutionFactor = seriesDilutionFactor(run.series, board);
  const top = seriesTop(run.series, board);
  const counts = runCounts(run, board.kinds);
  const plate = plateCounts(run);
  const pointCount = counts.points;
  const unit = top?.unit ?? '';
  const isRatio = unit === RATIO_NOTATION;
  const isPerWell = isCellsPerWell(unit);
  const show = (value: number) => {
    if (unit === PAIR_NOTATION) return formatRatio(value);
    return isRatio ? `1:${shortNumber(value)}` : readableAmount(formatNumber(value), unit);
  };
  const summary = [
    top ? show(top.value) : readReference(run.series.top).name || '?',
    `1:${Number.isNaN(dilutionFactor) ? '?' : shortNumber(dilutionFactor)}`,
    pointCount === undefined
      ? '? points'
      : `${pointCount} ${pointCount === 1 ? 'point' : 'points'}`,
  ].join(' · ');
  const inheritedRoundTo = roundToSetting.shared
    ? numberIn(board, roundToSetting.shared, 'µL')
    : roundToShown(roundToSetting);
  const base = {
    isCellsPerWell: isPerWell,
    roundTo: {
      own: roundToSetting.own,
      inherited: roundToSetting.own ? '' : inheritedRoundTo,
    },
    shared: Object.fromEntries(
      SERIES_PREP_KEYS.map(key => [key, sharedPrepField(protocol, board, run, key)])
    ) as Record<SeriesPrepKey, SharedPrepField>,
    summary,
  };
  if (!top || Number.isNaN(dilutionFactor)) {
    return {
      ...base,
      kind: 'problem',
      problem: `Give this series a ${lowerLead(seriesTopWord(run.series, board))} with a unit, and a ${lowerLead(DILUTION_FACTOR.word)}.`,
    };
  }
  if (dilutionFactor <= 1) return { ...base, kind: 'problem', problem: DILUTION_FACTOR_TOO_SMALL };
  const replicateCount = counts.replicates;
  if (pointCount === undefined || replicateCount === undefined) {
    return {
      ...base,
      kind: 'problem',
      problem: `Type how many ${lowerLead(POINTS.word)} and ${lowerLead(REPLICATES.word)} this series has, or paint it on a plate.`,
    };
  }
  const topCells = cellsPerTopUnit(protocol, run, unit, board);
  if ('problem' in topCells) return { ...base, kind: 'problem', problem: topCells.problem };
  const added = sharedMicroliters(protocol, board, run, 'volumePerWell');
  const wellVolume = sharedMicroliters(protocol, board, run, 'totalWellVolume');
  const shownVolume = lowerLead(VOLUME_PER_WELL.word);
  const shownWellVolume = lowerLead(TOTAL_WELL_VOLUME.word);
  if (!(added && added > 0)) {
    return {
      ...base,
      kind: 'problem',
      problem: `Set the ${shownVolume} here, or as "${ownPrepValueName(run.subject, 'volumePerWell')}" in Values.`,
    };
  }
  const wellVolumeProblem = isPerWell
    ? undefined
    : !(wellVolume && wellVolume > 0)
      ? `Set the ${shownWellVolume} here, or as "${TOTAL_WELL_VOLUME.word}" in Values.`
      : wellVolume < added
        ? `The ${shownVolume} is more than the ${shownWellVolume}.`
        : undefined;
  if (wellVolumeProblem) return { ...base, kind: 'problem', problem: wellVolumeProblem };
  const strengthAnswer = isPerWell ? undefined : lineAnswer(board, run, 'strength');
  const volumeAnswers = (['transfer', 'diluent', 'topVolume'] as const).map(line =>
    lineAnswer(board, run, line)
  );
  const blocked = [strengthAnswer, ...volumeAnswers].find(answer => answer && 'problem' in answer);
  if (blocked && 'problem' in blocked)
    return { ...base, kind: 'problem', problem: blocked.problem };
  const strength = strengthAnswer && 'magnitude' in strengthAnswer ? strengthAnswer.magnitude : NaN;
  const [transfer, diluent, total] = volumeAnswers.map(answer => inMicroliters(answer) ?? NaN);

  const inWell = (point: number) =>
    isRatio ? top.value * dilutionFactor ** point : top.value / dilutionFactor ** point;
  const cellsInWell = (point: number) => inWell(point) * topCells.cells;
  const platingConcAt = (point: number) =>
    formatNumberIn((cellsInWell(point) * MICROLITERS_PER_MILLILITER) / added, CELLS_PER_ML);
  const workingConcAt = (point: number) => {
    if (isPerWell) return platingConcAt(point);
    return show(isRatio ? inWell(point) / strength : inWell(point) * strength);
  };
  const stock = runStock(protocol, run, unit, board);
  const warnings: PrepWarning[] = [];
  const warn = (line: PrepLine, text: string) => warnings.push({ line, text });
  if (isRatio && top.value / strength < 1) {
    warn(
      'topWorking',
      `At ${shortNumber(strength)}× the top would need stock stronger than undiluted.`
    );
  }
  if (plate.replicates !== undefined && replicateCount < plate.replicates) {
    warn(
      'needed',
      `Makes enough for ${replicateCount} ${replicateCount === 1 ? 'replicate' : 'replicates'}, but the plate has ${plate.replicates} per point.`
    );
  }
  const stockAnswer = lineAnswer(board, run, 'stock');
  if (stock.kind === 'ready' && 'problem' in stockAnswer) warn('stock', stockAnswer.problem);
  const topDiluentAnswer = lineAnswer(board, run, 'topDiluent');
  const isStockTooWeak =
    'problem' in topDiluentAnswer && topDiluentAnswer.problem === STOCK_TOO_WEAK;
  let rawStock = inMicroliters(stockAnswer);
  if (rawStock !== undefined && isStockTooWeak) {
    const stockName =
      stock.kind === 'ready' ? `${stock.shown} ${stock.material}` : 'undiluted stock';
    warn(
      'stock',
      `The stock concentration (${stockName}) is lower than the top dilution (${workingConcAt(0)}${isPerWell ? ` ${CELLS_PER_ML}` : ''}).`
    );
    rawStock = undefined;
  }
  const fullest = diluent + transfer;
  const points = Array.from({ length: pointCount }, (_, point) => ({
    point: point + 1,
    wells: run.replicatesByPoint.get(point) ?? 0,
    volume: dialNumber(pipetteFor('series', diluent), point ? diluent : total),
    level: point === pointCount - 1 ? 1 : diluent / fullest,
    final:
      isPerWell && unit !== PAIR_NOTATION
        ? formatNumberIn(cellsInWell(point), unit)
        : show(inWell(point)),
    ...(unit === PAIR_NOTATION && { cellsPerWell: formatNumberIn(cellsInWell(point), 'cells') }),
    workingConc: workingConcAt(point),
  }));
  const topDiluent = inMicroliters(topDiluentAnswer);
  const diluentTotal = inMicroliters(lineAnswer(board, run, 'diluentTotal'));
  const { material: diluentMaterial, name: typedDiluent } = diluentChoice(protocol, chosenDiluent);
  const diluentLabel = diluentMaterial ? displayNameOf(diluentMaterial) : typedDiluent;
  const diluentName = diluentLabel || 'diluent';
  const restWells = pointCount > 2 ? `Then 2–${pointCount}` : 'Then 2';
  const totalLabel = `${diluentLabel || 'Diluent'} total`;
  const notes: Array<[string, string]> = [];
  if (rawStock !== undefined && topDiluent !== undefined) {
    notes.push([
      TOP_POSITION,
      `${dialed('series', total)} (${dialed('stock', rawStock)} stock + ${dialed('stock', topDiluent)} ${diluentName})`,
    ]);
  }
  if (pointCount > 1) {
    notes.push([
      restWells,
      `${dialed('series', diluent)} ${diluentName}${pointCount > 2 ? ' each' : ''}`,
    ]);
  }
  if (rawStock !== undefined && diluentTotal !== undefined) {
    notes.push([totalLabel, microliters(diluentTotal)]);
  } else {
    notes.push([totalLabel, `about ${microliters(total + diluent * (pointCount - 1))}`]);
  }
  return {
    ...base,
    kind: 'ready',
    ...(!isPerWell && { strength: `${shortNumber(strength)}×` }),
    finalLabel:
      unit === PAIR_NOTATION
        ? RATIO_LABEL
        : isPerWell
          ? CELLS_PER_WELL.word
          : FINAL_CONCENTRATION.word,
    workingLabel: isPerWell
      ? `${PLATING_CONCENTRATION.word} (${CELLS_PER_ML})`
      : `${WORKING_CONCENTRATION.word} (${shortNumber(strength)}×)`,
    points,
    platePoints: plate.points,
    isUneven: new Set(run.replicatesByPoint.values()).size > 1,
    transferText: dialed('series', transfer),
    stockText: rawStock === undefined ? undefined : dialed('stock', rawStock),
    stockShown:
      stock.kind === 'ready' ? stock.shown : stock.kind === 'undiluted' ? 'undiluted' : undefined,
    stock,
    notes,
    warnings,
  };
}

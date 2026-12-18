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
import { GENERAL, listWithAnd, lowerLead } from '../values/valueNames';
import { settingOf, type Setting } from '../values/valueSettings';

import {
  DILUTION_FACTOR_TOO_SMALL,
  ownPrepValueName,
  prepLineId,
  cardRoundTo,
  roundToOf,
  roundToShown,
  SHARED_PREP_VALUES,
  sharedPrepSource,
  STOCK_TOO_WEAK,
  STOCKS_TOO_WEAK,
  type SharedPrepKey,
} from './dilutionCalculations';
import { diluentChoice } from './dilutionDiluents';
import { cellsPerTopUnit, isCellsPerWell, runStock, type StockReading } from './dilutionStock';
import { dialNumber, pipetteFor, type PipetteUse } from './pipettes';
import { plateCounts, runCounts, seriesTopWord } from './seriesNumbers';

import type { DilutionGroup } from './dilutionGroups';
import type { DilutionRun } from './dilutionRuns';
import type { SingleDilution } from './singleDilutions';

interface PrepDrugPoint {
  final: string;
  cellsPerWell?: string;
  workingConc: string;
}

interface PrepPoint {
  point: number;
  wells: number;
  volume: string;
  microliters: number;
  level: number;
  drugs: PrepDrugPoint[];
}

export interface PrepDrug {
  key: string;
  subject: string;
  color: string | undefined;
  stock: StockReading;
  stockText: string | undefined;
  stockShown: string | undefined;
}

interface PrepWarning {
  id: string;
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
      drugs: PrepDrug[];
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

const inMicroliters = (answer: LineAnswer) =>
  'magnitude' in answer ? answer.magnitude / MICROLITER : undefined;

function numberIn(board: SolvedBoard, entry: BoardName, unit: string): string {
  if (entry.kind === 'value' && entry.unit === unit) return entry.value;
  const quantity = quantityOfName(board, entry);
  if (!quantity) return entry.kind === 'calculation' ? '?' : '';
  const { text } = formatQuantityIn(quantity, unit);
  return numbersInText(text)[0]?.text ?? text;
}

type PrepSubject = Pick<DilutionRun, 'links' | 'subject'>;

function sharedPrepField(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard,
  run: PrepSubject,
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
  run: PrepSubject,
  key: SharedPrepKey
) {
  const entry = sharedPrepSource(board.kinds, linkOwners(protocol, run, run.subject), key)?.entry;
  const quantity = entry && quantityOfName(board, entry);
  return quantity && quantity.magnitude / MICROLITER;
}

function wellVolumeProblem(
  added: number | undefined,
  wellVolume: number | undefined,
  isPerWell: boolean,
  subject: string
): string | undefined {
  const shownVolume = lowerLead(VOLUME_PER_WELL.word);
  const shownWellVolume = lowerLead(TOTAL_WELL_VOLUME.word);
  if (!(added && added > 0))
    return `Set the ${shownVolume} here, or as "${ownPrepValueName(subject, 'volumePerWell')}" in Values.`;
  if (isPerWell) return undefined;
  if (!(wellVolume && wellVolume > 0))
    return `Set the ${shownWellVolume} here, or as "${TOTAL_WELL_VOLUME.word}" in Values.`;
  return wellVolume < added ? `The ${shownVolume} is more than the ${shownWellVolume}.` : undefined;
}

function diluentNameOf(protocol: Pick<Protocol, 'materials'>, chosen: string): string {
  const { material, name } = diluentChoice(protocol, chosen);
  return material ? displayNameOf(material) : name;
}

const stockShownOf = (stock: StockReading): string | undefined =>
  stock.kind === 'ready' ? stock.shown : stock.kind === 'undiluted' ? 'undiluted' : undefined;

const amountShower = (unit: string) => (value: number) => {
  if (unit === PAIR_NOTATION) return formatRatio(value);
  return unit === RATIO_NOTATION
    ? `1:${shortNumber(value)}`
    : readableAmount(formatNumber(value), unit);
};

export function dilutionPrep(
  group: DilutionGroup,
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard,
  chosenDiluent: string
): DilutionPrep {
  const [lead] = group.runs;
  const isJoined = group.runs.length > 1;
  const roundToSetting = roundToOf(board.kinds, lead);
  const dilutionFactor = seriesDilutionFactor(lead.series, board);
  const tops = group.runs.map(run => seriesTop(run.series, board));
  const counts = runCounts(lead, board.kinds);
  const plate = plateCounts(lead);
  const pointCount = counts.points;
  const leadUnit = tops[0]?.unit ?? '';
  const isPerWell = isCellsPerWell(leadUnit);
  const summary = [
    group.runs
      .map((run, at) => {
        const top = tops[at];
        return top ? amountShower(top.unit)(top.value) : readReference(run.series.top).name || '?';
      })
      .join(' + '),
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
      SERIES_PREP_KEYS.map(key => [key, sharedPrepField(protocol, board, lead, key)])
    ) as Record<SeriesPrepKey, SharedPrepField>,
    summary,
  };
  const topless = group.runs.find((_, at) => !tops[at]);
  if (topless !== undefined || Number.isNaN(dilutionFactor)) {
    const named = isJoined && topless ? topless.subject || 'this drug' : 'this series';
    return {
      ...base,
      kind: 'problem',
      problem: `Give ${named} a ${lowerLead(seriesTopWord((topless ?? lead).series, board))} with a unit, and a ${lowerLead(DILUTION_FACTOR.word)}.`,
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
  const topCells = group.runs.map((run, at) =>
    cellsPerTopUnit(protocol, run, tops[at]?.unit ?? '', board)
  );
  const cellsProblem = topCells.find(cells => 'problem' in cells);
  if (cellsProblem && 'problem' in cellsProblem)
    return { ...base, kind: 'problem', problem: cellsProblem.problem };
  const added = sharedMicroliters(protocol, board, lead, 'volumePerWell') ?? NaN;
  const volumeProblem = wellVolumeProblem(
    added,
    sharedMicroliters(protocol, board, lead, 'totalWellVolume'),
    isPerWell,
    lead.subject
  );
  if (volumeProblem) return { ...base, kind: 'problem', problem: volumeProblem };
  const strengthAnswer = isPerWell ? undefined : answerOf(board, prepLineId(group, 'strength'));
  const volumeAnswers = (['transfer', 'diluent', 'topVolume'] as const).map(line =>
    answerOf(board, prepLineId(group, line))
  );
  const blocked = [strengthAnswer, ...volumeAnswers].find(answer => answer && 'problem' in answer);
  if (blocked && 'problem' in blocked)
    return { ...base, kind: 'problem', problem: blocked.problem };
  const strength = strengthAnswer && 'magnitude' in strengthAnswer ? strengthAnswer.magnitude : NaN;
  const [transfer, diluent, total] = volumeAnswers.map(answer => inMicroliters(answer) ?? NaN);
  const warnings: PrepWarning[] = [];
  const warn = (id: string, text: string) => warnings.push({ id, text });

  const drugs = group.runs.map((run, at) => {
    const { value: topValue, unit } = tops[at] ?? { value: NaN, unit: '' };
    const isRatio = unit === RATIO_NOTATION;
    const cells = topCells[at];
    const show = amountShower(unit);
    const inWell = (point: number) =>
      isRatio ? topValue * dilutionFactor ** point : topValue / dilutionFactor ** point;
    const cellsInWell = (point: number) => inWell(point) * ('cells' in cells ? cells.cells : 1);
    const platingConcAt = (point: number) =>
      formatNumberIn((cellsInWell(point) * MICROLITERS_PER_MILLILITER) / added, CELLS_PER_ML);
    const workingConcAt = (point: number) => {
      if (isPerWell) return platingConcAt(point);
      return show(isRatio ? inWell(point) / strength : inWell(point) * strength);
    };
    const stock = runStock(protocol, run, unit, board);
    const stockAnswer = answerOf(board, prepLineId(run, 'stock'));
    return {
      run,
      stock,
      isStrongerThanUndiluted: isRatio && topValue / strength < 1,
      stockProblem:
        stock.kind === 'ready' && 'problem' in stockAnswer ? stockAnswer.problem : undefined,
      rawStock: inMicroliters(stockAnswer),
      workingConcAt,
      pointView: (point: number): PrepDrugPoint => ({
        final:
          isPerWell && unit !== PAIR_NOTATION
            ? formatNumberIn(cellsInWell(point), unit)
            : show(inWell(point)),
        ...(unit === PAIR_NOTATION && {
          cellsPerWell: formatNumberIn(cellsInWell(point), 'cells'),
        }),
        workingConc: workingConcAt(point),
      }),
    };
  });
  for (const drug of drugs.filter(each => each.isStrongerThanUndiluted)) {
    warn(
      prepLineId(drug.run, 'topWorking'),
      `At ${shortNumber(strength)}× the top would need stock stronger than undiluted.`
    );
  }
  if (plate.replicates !== undefined && replicateCount < plate.replicates) {
    warn(
      prepLineId(group, 'needed'),
      `Makes enough for ${replicateCount} ${replicateCount === 1 ? 'replicate' : 'replicates'}, but the plate has ${plate.replicates} per point.`
    );
  }
  for (const { run, stockProblem } of drugs) {
    if (stockProblem) warn(prepLineId(run, 'stock'), stockProblem);
  }
  const topDiluentAnswer = answerOf(board, prepLineId(group, 'topDiluent'));
  const isStockTooWeak =
    'problem' in topDiluentAnswer &&
    (topDiluentAnswer.problem === STOCK_TOO_WEAK || topDiluentAnswer.problem === STOCKS_TOO_WEAK);
  let rawStocks = drugs.map(drug => drug.rawStock);
  if (isStockTooWeak && rawStocks.every(raw => raw !== undefined)) {
    if (isJoined) {
      const taken = rawStocks.reduce((sum, raw) => sum + (raw ?? 0), 0);
      warn(
        prepLineId(group, 'topDiluent'),
        `The ${listWithAnd(group.runs.map(run => run.subject))} stocks together are more than the top tube holds (${microliters(taken)} in ${microliters(total)}).`
      );
    } else {
      const [{ stock, workingConcAt }] = drugs;
      const stockName =
        stock.kind === 'ready' ? `${stock.shown} ${stock.material}` : 'undiluted stock';
      warn(
        prepLineId(lead, 'stock'),
        `The stock concentration (${stockName}) is lower than the top dilution (${workingConcAt(0)}${isPerWell ? ` ${CELLS_PER_ML}` : ''}).`
      );
    }
    rawStocks = rawStocks.map(() => undefined);
  }
  const fullest = diluent + transfer;
  const points = Array.from({ length: pointCount }, (_, point) => ({
    point: point + 1,
    wells: lead.replicatesByPoint.get(point) ?? 0,
    volume: dialed('series', point ? diluent : total),
    microliters: point ? diluent : total,
    level: point === pointCount - 1 ? 1 : diluent / fullest,
    drugs: drugs.map(drug => drug.pointView(point)),
  }));
  const topDiluent = inMicroliters(topDiluentAnswer);
  const diluentTotal = inMicroliters(answerOf(board, prepLineId(group, 'diluentTotal')));
  const diluentLabel = diluentNameOf(protocol, chosenDiluent);
  const diluentName = diluentLabel || 'diluent';
  const restWells = pointCount > 2 ? `Then 2–${pointCount}` : 'Then 2';
  const totalLabel = `${diluentLabel || 'Diluent'} total`;
  const notes: Array<[string, string]> = [];
  const hasStocks = rawStocks.every(raw => raw !== undefined);
  if (hasStocks && topDiluent !== undefined) {
    const stockParts = rawStocks.map((raw, at) =>
      isJoined
        ? `${dialed('stock', raw ?? 0)} ${group.runs[at].subject} stock`
        : `${dialed('stock', raw ?? 0)} stock`
    );
    notes.push([
      TOP_POSITION,
      `${dialed('series', total)} (${[...stockParts, `${dialed('stock', topDiluent)} ${diluentName}`].join(' + ')})`,
    ]);
  }
  if (pointCount > 1) {
    notes.push([
      restWells,
      `${dialed('series', diluent)} ${diluentName}${pointCount > 2 ? ' each' : ''}`,
    ]);
  }
  if (hasStocks && diluentTotal !== undefined) {
    notes.push([totalLabel, microliters(diluentTotal)]);
  } else {
    notes.push([totalLabel, `about ${microliters(total + diluent * (pointCount - 1))}`]);
  }
  return {
    ...base,
    kind: 'ready',
    ...(!isPerWell && { strength: `${shortNumber(strength)}×` }),
    finalLabel:
      leadUnit === PAIR_NOTATION
        ? RATIO_LABEL
        : isPerWell
          ? CELLS_PER_WELL.word
          : FINAL_CONCENTRATION.word,
    workingLabel: isPerWell
      ? `${PLATING_CONCENTRATION.word} (${CELLS_PER_ML})`
      : `${WORKING_CONCENTRATION.word} (${shortNumber(strength)}×)`,
    points,
    platePoints: plate.points,
    isUneven: new Set(lead.replicatesByPoint.values()).size > 1,
    transferText: dialed('series', transfer),
    drugs: drugs.map(({ run, stock }, at) => {
      const raw = rawStocks[at];
      return {
        key: run.key,
        subject: run.subject,
        color: run.color,
        stock,
        stockText: raw === undefined ? undefined : dialed('stock', raw),
        stockShown: stockShownOf(stock),
      };
    }),
    notes,
    warnings,
  };
}

const MAKE_LABEL = 'Make';

export function singleDilutionPrep(
  single: SingleDilution,
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  board: SolvedBoard,
  chosenDiluent: string
): DilutionPrep {
  const show = amountShower(single.unit);
  const roundTo = cardRoundTo(board.kinds);
  const base = {
    isCellsPerWell: false,
    roundTo: {
      own: '',
      inherited: roundTo.shared ? numberIn(board, roundTo.shared, 'µL') : roundToShown(roundTo),
    },
    shared: Object.fromEntries(
      SERIES_PREP_KEYS.map(key => [key, sharedPrepField(protocol, board, single, key)])
    ) as Record<SeriesPrepKey, SharedPrepField>,
    summary: `${show(single.value)} · ${single.wells} ${single.wells === 1 ? 'well' : 'wells'}`,
  };
  const volumeProblem = wellVolumeProblem(
    sharedMicroliters(protocol, board, single, 'volumePerWell'),
    sharedMicroliters(protocol, board, single, 'totalWellVolume'),
    false,
    single.subject
  );
  if (volumeProblem) return { ...base, kind: 'problem', problem: volumeProblem };
  const [strengthAnswer, totalAnswer] = (['strength', 'tubeVolume'] as const).map(line =>
    answerOf(board, prepLineId(single, line))
  );
  const blocked = [strengthAnswer, totalAnswer].find(answer => 'problem' in answer);
  if (blocked && 'problem' in blocked)
    return { ...base, kind: 'problem', problem: blocked.problem };
  const strength = 'magnitude' in strengthAnswer ? strengthAnswer.magnitude : NaN;
  const total = inMicroliters(totalAnswer) ?? NaN;
  const working = show(single.value * strength);
  const stock = runStock(protocol, single, single.unit, board);
  const stockAnswer = answerOf(board, prepLineId(single, 'stock'));
  const diluentAnswer = answerOf(board, prepLineId(single, 'tubeDiluent'));
  const warnings: PrepWarning[] = [];
  if (stock.kind === 'ready' && 'problem' in stockAnswer) {
    warnings.push({ id: prepLineId(single, 'stock'), text: stockAnswer.problem });
  }
  let rawStock = inMicroliters(stockAnswer);
  if (
    rawStock !== undefined &&
    'problem' in diluentAnswer &&
    diluentAnswer.problem === STOCK_TOO_WEAK
  ) {
    const stockName =
      stock.kind === 'ready' ? `${stock.shown} ${stock.material}` : 'undiluted stock';
    warnings.push({
      id: prepLineId(single, 'stock'),
      text: `The stock concentration (${stockName}) is lower than the working conc. (${working}).`,
    });
    rawStock = undefined;
  }
  const diluent = inMicroliters(diluentAnswer);
  const made = dialed('series', total);
  return {
    ...base,
    kind: 'ready',
    strength: `${shortNumber(strength)}×`,
    finalLabel: FINAL_CONCENTRATION.word,
    workingLabel: `${WORKING_CONCENTRATION.word} (${shortNumber(strength)}×)`,
    points: [
      {
        point: 1,
        wells: single.wells,
        volume: made,
        microliters: total,
        level: 1,
        drugs: [{ final: show(single.value), workingConc: working }],
      },
    ],
    platePoints: undefined,
    isUneven: false,
    transferText: '',
    drugs: [
      {
        key: single.key,
        subject: single.subject,
        color: single.color,
        stock,
        stockText: rawStock === undefined ? undefined : dialed('stock', rawStock),
        stockShown: stockShownOf(stock),
      },
    ],
    notes: [
      [
        MAKE_LABEL,
        rawStock !== undefined && diluent !== undefined
          ? `${made} (${dialed('stock', rawStock)} stock + ${dialed('stock', diluent)} ${diluentNameOf(protocol, chosenDiluent) || 'diluent'})`
          : made,
      ],
    ],
    warnings,
  };
}

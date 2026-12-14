import { unitScale, type MaterialItem, type Protocol } from '@odysseus/shared-schemas';

import {
  kindIndex,
  nameKey,
  type BoardName,
  type CalculationGap,
  type KindIndex,
  type SolvedBoard,
  type WorkedOutGroup,
} from '../formulas/boardCalculation';
import { referenceText } from '../formulas/nameReferences';
import {
  dimensionKey,
  FOLD_UNIT,
  PAIR_NOTATION,
  RATIO_NOTATION,
  readNumber,
} from '../formulas/quantities';
import { CELLS_PER_ML } from '../materials/cellStock';
import { fieldName, materialFields } from '../materials/materialCatalog';
import { displayNameOf } from '../materials/materialLookup';
import { linkOwner, linkOwners } from '../materials/plateLinks';
import { seriesUnit } from '../plateMap/plateSeries';
import { ownSeriesValue } from '../plateMap/seriesValues';
import { boardKind } from '../terms/savedTerms';
import {
  DILUENT_IN_TOP,
  DILUTION_VOLUME_PER_WELL,
  EXTRA,
  MOLECULAR_WEIGHT,
  ROUND_TO,
  STOCK_CONCENTRATION,
  TOP_VOLUME,
  TOP_WORKING_CONCENTRATION,
  TOTAL_WELL_VOLUME,
  VOLUME_NEEDED,
  VOLUME_PER_WELL,
  WORKING_STRENGTH,
} from '../terms/termList';
import { findTerm, totalWellVolumeGap } from '../terms/termLookup';
import { assaySetupTitleOf, GENERAL, joinValueName, lowerLead } from '../values/valueNames';

import { diluentChoice, diluentNeedId, runDiluents, type DiluentChoice } from './dilutionDiluents';
import { dilutionRuns, firstRuns, isDilutionRun, runTags, type DilutionRun } from './dilutionRuns';
import {
  cellsPerTopUnit,
  cellStockSource,
  isCellsPerWell,
  materialStock,
  runMaterial,
  STOCK_FIELD,
  WEIGHT_FIELD,
  MASS_CONCENTRATION,
} from './dilutionStock';
import { isTypedCount, seriesNumbers, type SeriesField } from './seriesNumbers';

const DEFAULT_ROUND_TO = '5';

const ROUND_TO_LABEL = lowerLead(ROUND_TO.word);

const hasNumber = (entry: BoardName) => entry.kind !== 'value' || !!entry.value.trim();

const assaySetupRoundTo = (kinds: KindIndex): BoardName | undefined => {
  const entry = findTerm(kinds, ROUND_TO, [GENERAL]);
  return entry && hasNumber(entry) ? entry : undefined;
};

interface RoundToSetting {
  own: string;
  shared: BoardName | undefined;
}

export function roundToOf(kinds: KindIndex, run: DilutionRun): RoundToSetting {
  const own = run.series.prep?.roundTo?.trim() ?? '';
  return { own, shared: own ? undefined : assaySetupRoundTo(kinds) };
}

export const roundToShown = ({ own, shared }: RoundToSetting): string =>
  own || (shared?.kind === 'value' ? shared.value : DEFAULT_ROUND_TO);

export const SHARED_PREP_VALUES = {
  totalWellVolume: {
    term: TOTAL_WELL_VOLUME,
    assaySetupTerm: TOTAL_WELL_VOLUME,
    unit: 'µL',
    readsFrom: 'assaySetup',
  },
  volumePerWell: {
    term: VOLUME_PER_WELL,
    assaySetupTerm: DILUTION_VOLUME_PER_WELL,
    unit: 'µL',
    readsFrom: 'ownThenAssaySetup',
  },
  extra: { term: EXTRA, assaySetupTerm: EXTRA, unit: '%', readsFrom: 'ownThenAssaySetup' },
} as const;

export type SharedPrepKey = keyof typeof SHARED_PREP_VALUES;

interface SharedPrepSource {
  entry: BoardName;
  isAssaySetup: boolean;
}

export function sharedPrepSource(
  kinds: KindIndex,
  owners: readonly string[],
  key: SharedPrepKey
): SharedPrepSource | undefined {
  const { term, assaySetupTerm, readsFrom } = SHARED_PREP_VALUES[key];
  for (const owner of readsFrom === 'assaySetup' ? [] : owners) {
    const own = findTerm(kinds, term, [owner]);
    if (own && hasNumber(own)) return { entry: own, isAssaySetup: false };
  }
  const general = findTerm(kinds, assaySetupTerm, [GENERAL]);
  return general && hasNumber(general) ? { entry: general, isAssaySetup: true } : undefined;
}

export const ownPrepValueName = (subject: string, key: SharedPrepKey): string =>
  joinValueName(subject, SHARED_PREP_VALUES[key].term.word);

const PREP_LINES = {
  strength: lowerLead(WORKING_STRENGTH.word),
  needed: lowerLead(VOLUME_NEEDED.word),
  transfer: 'transfer',
  diluent: 'diluent per point',
  topVolume: lowerLead(TOP_VOLUME.word),
  topWorking: lowerLead(TOP_WORKING_CONCENTRATION.word),
  stock: 'stock to take',
  topDiluent: lowerLead(DILUENT_IN_TOP.word),
  diluentTotal: 'diluent total',
} as const;

export type PrepLine = keyof typeof PREP_LINES;

export const DILUTION_FACTOR_TOO_SMALL = 'The dilution factor has to be greater than 1.';

export const STOCK_TOO_WEAK = 'The stock concentration is lower than the top dilution.';

const VOLUME_LINES: ReadonlySet<PrepLine> = new Set([
  'needed',
  'transfer',
  'diluent',
  'topVolume',
  'stock',
  'topDiluent',
  'diluentTotal',
]);

const INTERMEDIATE_LINES: ReadonlySet<PrepLine> = new Set([
  'strength',
  'needed',
  'topVolume',
  'topWorking',
]);

export const prepLineId = (run: Pick<DilutionRun, 'key'>, line: PrepLine): string =>
  `${run.key}:prep:${line}`;

export const prepRoundToId = (run: DilutionRun): string => `${run.key}:prep:roundTo`;

const dimensionOf = (unit: string) => dimensionKey(unitScale(unit)?.dimension ?? {});

function fieldNameOf(material: MaterialItem, key: string): string | undefined {
  const definition = materialFields(material).find(candidate => candidate.key === key);
  return definition && fieldName(material, definition);
}

type StockSource =
  | { formula: (topVolume: string, topWorking: string) => string }
  | { problem: string };

function stockSource(
  protocol: Protocol,
  run: DilutionRun,
  topUnit: string,
  names: ReadonlyMap<string, BoardName>,
  kinds: KindIndex
): StockSource {
  const cells = cellStockSource(protocol, run, topUnit, kinds);
  if (cells) {
    return 'issue' in cells
      ? { problem: cells.issue }
      : { formula: (volume, working) => `${volume} × ${working} ÷ ${cells.entry.name}` };
  }
  const material = runMaterial(protocol, run);
  const reading = materialStock(protocol, run, topUnit);
  if (reading.kind === 'undiluted')
    return { formula: (volume, working) => `${volume} × ${working}` };
  if (reading.kind !== 'ready') return { problem: reading.issue };
  const stock = material && fieldNameOf(material, STOCK_FIELD);
  if (!material || !stock || !names.has(nameKey(stock))) {
    return {
      problem: `${reading.material}'s ${lowerLead(STOCK_CONCENTRATION.word)} isn't shown in Materials.`,
    };
  }
  const stockKind = dimensionOf(reading.unit);
  const seriesKind = dimensionOf(isCellsPerWell(topUnit) ? CELLS_PER_ML : topUnit);
  if (stockKind === seriesKind)
    return { formula: (volume, working) => `${volume} × ${working} ÷ ${stock}` };
  const weight = fieldNameOf(material, WEIGHT_FIELD);
  if (!weight || !names.has(nameKey(weight))) {
    return {
      problem: `${material.name.trim()}'s ${MOLECULAR_WEIGHT.word} isn't shown in Materials.`,
    };
  }
  return stockKind === MASS_CONCENTRATION
    ? { formula: (volume, working) => `${volume} × ${working} × ${weight} ÷ ${stock}` }
    : { formula: (volume, working) => `${volume} × ${working} ÷ (${stock} × ${weight})` };
}

function missingSharedValue(
  subject: string,
  volume: string | undefined,
  hasWellVolume: boolean,
  assaySetupTitle: string
): CalculationGap | undefined {
  if (!volume) {
    const need = ownPrepValueName(subject, 'volumePerWell');
    return { problem: `Needs "${need}" in Values, the volume added to each well`, need };
  }
  return hasWellVolume ? undefined : totalWellVolumeGap(assaySetupTitle);
}

interface RunNaming {
  tag: string;
  isFirst: boolean;
  names: ReadonlyMap<string, BoardName>;
  kinds: KindIndex;
  board: SolvedBoard;
}

function runNames(
  protocol: Protocol,
  run: DilutionRun,
  { tag, isFirst, names, kinds, board }: RunNaming
): BoardName[] {
  const subject = run.subject;
  const roundToSetting = roundToOf(kinds, run);
  const named = (label: string) => `${subject} ${label}${tag}`;
  const owner = linkOwner(protocol, run, subject);
  const owners = linkOwners(protocol, run, subject);
  const shared = (key: SharedPrepKey) => sharedPrepSource(kinds, owners, key)?.entry.name;
  const line = (key: PrepLine) => named(PREP_LINES[key]);
  const volume = shared('volumePerWell');
  const wellVolume = shared('totalWellVolume');
  const extra = shared('extra');
  const roundTo = roundToSetting.shared?.name ?? named(ROUND_TO_LABEL);
  const numbers = seriesNumbers(run, tag, kinds).map(number => ({
    ...number,
    name:
      (isFirst ? ownSeriesValue(kinds, owner, run.series, number.field)?.name : undefined) ??
      number.name,
  }));
  const numberName = (field: SeriesField) => {
    const number = numbers.find(candidate => candidate.field === field);
    return number && (names.has(nameKey(number.name)) ? referenceText(number) : number.name);
  };
  const topUnit = seriesUnit(run.series, board);
  const top = numberName('top') ?? run.series.top.trim();
  const fold = numberName('dilutionFactor') ?? run.series.dilutionFactor.trim();
  const replicates = numberName('replicates');
  const points = numberName('points');
  const roundsTo = (readNumber(roundToShown(roundToSetting)) ?? 0) > 0 ? roundTo : '1 µL';
  const stock = stockSource(protocol, run, topUnit, names, kinds);
  const isPerWell = isCellsPerWell(topUnit);
  const topCells = cellsPerTopUnit(protocol, run, topUnit, board);
  const topPerWell =
    topUnit === PAIR_NOTATION && 'cells' in topCells ? `${top} × ${topCells.cells} cells` : top;
  const hasStock = 'formula' in stock;

  const formulas: Record<PrepLine, string> = {
    strength: `${wellVolume} ÷ ${volume}`,
    needed: `${replicates} × ${volume}${extra ? ` × (1 + ${extra})` : ''}`,
    transfer: `round up(${line('needed')} ÷ (${fold} − 1), ${roundsTo})`,
    diluent: `${line('transfer')} × (${fold} − 1)`,
    topVolume: `${line('transfer')} + ${line('diluent')}`,
    topWorking: isPerWell ? `${topPerWell} ÷ ${volume}` : `${top} × ${line('strength')}`,
    stock: hasStock ? stock.formula(line('topVolume'), line('topWorking')) : '',
    topDiluent: `${line('topVolume')} − ${line('stock')}`,
    diluentTotal: `${line(hasStock ? 'topDiluent' : 'topVolume')} + ${line('diluent')} × (${points} − 1)`,
  };
  const units: Partial<Record<PrepLine, string>> = {
    strength: FOLD_UNIT,
    ...(topUnit === RATIO_NOTATION && { topWorking: RATIO_NOTATION }),
    ...(isPerWell && { topWorking: CELLS_PER_ML }),
  };
  const negativeProblems: Partial<Record<PrepLine, string>> = {
    transfer: DILUTION_FACTOR_TOO_SMALL,
    topDiluent: STOCK_TOO_WEAK,
  };
  const group: WorkedOutGroup = {
    key: run.key,
    subject,
    title: `Dilution prep for ${run.places.join(', ')}`,
    settings: { type: 'dilutions' },
  };
  const seriesInputs = numbers.map((number): BoardName => {
    const kindOf = tag ? undefined : boardKind({ key: number.term.key }, owner);
    const isCounted =
      (number.field === 'points' || number.field === 'replicates') &&
      !isTypedCount(run, number.field) &&
      !number.isInherited &&
      number.counted !== undefined;
    return isCounted
      ? {
          kind: 'count',
          id: number.id,
          name: number.name,
          count: Number(number.value),
          workedOut: group,
          origin: { type: 'plateMap', shows: run.members[0]?.plateId ?? '' },
          ...(kindOf && { kindOf }),
        }
      : {
          kind: 'value',
          id: number.id,
          name: number.name,
          value: number.value,
          unit: number.unit,
          ...(number.isInherited && { isInherited: true }),
          workedOut: group,
          origin: { type: 'dilutions' },
          ...(kindOf && { kindOf }),
        };
  });
  const inputs: BoardName[] = roundToSetting.shared
    ? []
    : [
        {
          kind: 'value',
          id: prepRoundToId(run),
          name: roundTo,
          value: roundToShown(roundToSetting),
          unit: 'µL',
          workedOut: group,
          origin: { type: 'dilutions' },
        },
      ];
  const lineKeys = (Object.keys(formulas) as PrepLine[]).filter(
    key => !(isPerWell && key === 'strength')
  );
  const takenName = [...inputs.map(entry => entry.name), ...lineKeys.map(line)].find(name =>
    names.has(nameKey(name))
  );
  const gap: CalculationGap | undefined = takenName
    ? { problem: `Rename "${takenName}": the ${subject} dilution prep needs that name.` }
    : 'problem' in topCells
      ? { problem: topCells.problem }
      : missingSharedValue(subject, volume, isPerWell || !!wellVolume, assaySetupTitleOf(protocol));
  const lines = lineKeys
    .filter(key => !names.has(nameKey(line(key))))
    .map(
      (key): BoardName => ({
        kind: 'calculation',
        id: prepLineId(run, key),
        name: line(key),
        formula: gap ? '' : formulas[key],
        unit: units[key] ?? '',
        workedOut: group,
        ...(VOLUME_LINES.has(key) && { isVolume: true }),
        ...(INTERMEDIATE_LINES.has(key) && { isIntermediate: true }),
        ...(negativeProblems[key] && { problemIfNegative: negativeProblems[key] }),
        ...(gap ?? (key === 'stock' && !hasStock && { problem: stock.problem })),
      })
    );
  return takenName ? [...seriesInputs, ...lines] : [...seriesInputs, ...inputs, ...lines];
}

interface DiluentTotals {
  choice: DiluentChoice;
  totals: string[];
}

function diluentNeedNames(
  uses: ReadonlyMap<string, DiluentTotals>,
  names: ReadonlyMap<string, BoardName>
): BoardName[] {
  return [...uses.values()].map(({ choice, totals }) => {
    const shownName = choice.material ? displayNameOf(choice.material) : choice.name;
    const needName = `Total ${lowerLead(shownName)} needed`;
    return {
      kind: 'calculation',
      id: diluentNeedId(choice),
      name: needName,
      formula: totals.join(' + '),
      unit: '',
      workedOut: {
        key: diluentNeedId(choice),
        subject: shownName,
        title: `${shownName} for dilutions`,
        settings: { type: 'dilutions' },
      },
      ...(names.has(nameKey(needName)) && {
        problem: `Rename "${needName}": the dilution prep needs that name.`,
      }),
    };
  });
}

export function dilutionCalculationNames(
  protocol: Protocol,
  taken: readonly BoardName[],
  board: SolvedBoard
): BoardName[] {
  const names = new Map(taken.map(entry => [nameKey(entry.name), entry]));
  const kinds = kindIndex(taken, false);
  const allRuns = dilutionRuns(protocol);
  const tags = runTags(protocol.series, allRuns);
  const first = new Set(firstRuns(protocol, allRuns).values());
  const runs = allRuns.filter(run => isDilutionRun(run, board));
  const diluents = runDiluents(runs, protocol.diluent);
  const uses = new Map<string, DiluentTotals>();
  const runEntries = runs.flatMap(run => {
    const tag = tags.get(run.key);
    if (tag === undefined) return [];
    const diluent = diluents.get(run.key);
    if (diluent) {
      const choice = diluentChoice(protocol, diluent);
      const use = uses.get(choice.key) ?? { choice, totals: [] };
      use.totals.push(`${run.subject} ${PREP_LINES.diluentTotal}${tag}`);
      uses.set(choice.key, use);
    }
    return runNames(protocol, run, { tag, isFirst: first.has(run), names, kinds, board });
  });
  return [...runEntries, ...diluentNeedNames(uses, names)];
}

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
  WORKING_CONCENTRATION,
  WORKING_STRENGTH,
} from '../terms/termList';
import { findTerm, totalWellVolumeGap } from '../terms/termLookup';
import { assaySetupTitleOf, GENERAL, joinValueName, lowerLead } from '../values/valueNames';

import { diluentChoice, diluentNeedId, runDiluents, type DiluentChoice } from './dilutionDiluents';
import { dilutionGroups, type DilutionGroup } from './dilutionGroups';
import { dilutionRuns, firstRuns, runTags, type DilutionRun } from './dilutionRuns';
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
import { singleDilutions, type SingleDilution } from './singleDilutions';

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

export const cardRoundTo = (kinds: KindIndex): RoundToSetting => ({
  own: '',
  shared: assaySetupRoundTo(kinds),
});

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
  tubeVolume: 'tube vol.',
  working: lowerLead(WORKING_CONCENTRATION.word),
  tubeDiluent: 'diluent in tube',
} as const;

export type PrepLine = keyof typeof PREP_LINES;

export const DILUTION_FACTOR_TOO_SMALL = 'The dilution factor has to be greater than 1.';

export const STOCK_TOO_WEAK = 'The stock concentration is lower than the top dilution.';

export const STOCKS_TOO_WEAK = 'The stocks together are more than the top tube holds.';

const VOLUME_LINES: ReadonlySet<PrepLine> = new Set([
  'needed',
  'transfer',
  'diluent',
  'topVolume',
  'stock',
  'topDiluent',
  'diluentTotal',
  'tubeVolume',
  'tubeDiluent',
]);

const INTERMEDIATE_LINES: ReadonlySet<PrepLine> = new Set([
  'strength',
  'needed',
  'topVolume',
  'topWorking',
  'working',
]);

export const prepLineId = (made: { key: string }, line: PrepLine): string =>
  `${made.key}:prep:${line}`;

export const prepRoundToId = (group: Pick<DilutionGroup, 'key'>): string =>
  `${group.key}:prep:roundTo`;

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
  run: Pick<DilutionRun, 'links' | 'subject'>,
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
}

interface GroupNaming {
  namingOf: (run: DilutionRun) => RunNaming;
  names: ReadonlyMap<string, BoardName>;
  kinds: KindIndex;
  board: SolvedBoard;
}

interface LineSpec {
  key: PrepLine;
  id: string;
  name: string;
  formula: string;
  unit: string;
  problem: string | undefined;
}

function drugNaming(
  protocol: Protocol,
  run: DilutionRun,
  { tag, isFirst }: RunNaming,
  { names, kinds, board }: Omit<GroupNaming, 'namingOf'>
) {
  const owner = linkOwner(protocol, run, run.subject);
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
  const topCells = cellsPerTopUnit(protocol, run, topUnit, board);
  return {
    run,
    tag,
    owner,
    numbers,
    numberName,
    topUnit,
    top,
    topPerWell:
      topUnit === PAIR_NOTATION && 'cells' in topCells ? `${top} × ${topCells.cells} cells` : top,
    topCells,
    isPerWell: isCellsPerWell(topUnit),
    stock: stockSource(protocol, run, topUnit, names, kinds),
    line: (key: PrepLine) => `${run.subject} ${PREP_LINES[key]}${tag}`,
  };
}

type DrugNaming = ReturnType<typeof drugNaming>;

function seriesInputsOf(drug: DrugNaming, workedOut: WorkedOutGroup): BoardName[] {
  const { run, tag, owner } = drug;
  return drug.numbers.map((number): BoardName => {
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
          workedOut,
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
          workedOut,
          origin: { type: 'dilutions' },
          ...(kindOf && { kindOf }),
        };
  });
}

function groupNames(
  protocol: Protocol,
  group: DilutionGroup,
  { namingOf, ...naming }: GroupNaming
): BoardName[] {
  const { names, kinds } = naming;
  const [lead] = group.runs;
  const { tag } = namingOf(lead);
  const subject = group.subject;
  const roundToSetting = roundToOf(kinds, lead);
  const named = (label: string) => `${subject} ${label}${tag}`;
  const owners = linkOwners(protocol, lead, lead.subject);
  const shared = (key: SharedPrepKey) => sharedPrepSource(kinds, owners, key)?.entry.name;
  const line = (key: PrepLine) => named(PREP_LINES[key]);
  const volume = shared('volumePerWell');
  const wellVolume = shared('totalWellVolume');
  const extra = shared('extra');
  const roundTo = roundToSetting.shared?.name ?? named(ROUND_TO_LABEL);
  const drugs = group.runs.map(run => drugNaming(protocol, run, namingOf(run), naming));
  const [leadDrug] = drugs;
  const fold = leadDrug.numberName('dilutionFactor') ?? lead.series.dilutionFactor.trim();
  const replicates = leadDrug.numberName('replicates');
  const points = leadDrug.numberName('points');
  const roundsTo = (readNumber(roundToShown(roundToSetting)) ?? 0) > 0 ? roundTo : '1 µL';
  const isPerWell = leadDrug.isPerWell;
  const hasStock = drugs.every(drug => 'formula' in drug.stock);
  const workedOut: WorkedOutGroup = {
    key: group.key,
    subject,
    title: `Dilution prep for ${lead.places.join(', ')}`,
    settings: { type: 'dilutions' },
  };
  const sharedSpec = (key: PrepLine, formula: string, unit = ''): LineSpec => ({
    key,
    id: prepLineId(group, key),
    name: line(key),
    formula,
    unit,
    problem: undefined,
  });
  const drugSpecs = drugs.flatMap((drug): LineSpec[] => [
    {
      key: 'topWorking',
      id: prepLineId(drug.run, 'topWorking'),
      name: drug.line('topWorking'),
      formula: drug.isPerWell
        ? `${drug.topPerWell} ÷ ${volume}`
        : `${drug.top} × ${line('strength')}`,
      unit: drug.topUnit === RATIO_NOTATION ? RATIO_NOTATION : drug.isPerWell ? CELLS_PER_ML : '',
      problem: undefined,
    },
    {
      key: 'stock',
      id: prepLineId(drug.run, 'stock'),
      name: drug.line('stock'),
      formula:
        'formula' in drug.stock
          ? drug.stock.formula(line('topVolume'), drug.line('topWorking'))
          : '',
      unit: '',
      problem: 'problem' in drug.stock ? drug.stock.problem : undefined,
    },
  ]);
  const specs: LineSpec[] = [
    ...(isPerWell ? [] : [sharedSpec('strength', `${wellVolume} ÷ ${volume}`, FOLD_UNIT)]),
    sharedSpec('needed', `${replicates} × ${volume}${extra ? ` × (1 + ${extra})` : ''}`),
    sharedSpec('transfer', `round up(${line('needed')} ÷ (${fold} − 1), ${roundsTo})`),
    sharedSpec('diluent', `${line('transfer')} × (${fold} − 1)`),
    sharedSpec('topVolume', `${line('transfer')} + ${line('diluent')}`),
    ...drugSpecs,
    sharedSpec(
      'topDiluent',
      [line('topVolume'), ...drugs.map(drug => drug.line('stock'))].join(' − ')
    ),
    sharedSpec(
      'diluentTotal',
      `${line(hasStock ? 'topDiluent' : 'topVolume')} + ${line('diluent')} × (${points} − 1)`
    ),
  ];
  const negativeProblems: Partial<Record<PrepLine, string>> = {
    transfer: DILUTION_FACTOR_TOO_SMALL,
    topDiluent: drugs.length > 1 ? STOCKS_TOO_WEAK : STOCK_TOO_WEAK,
  };
  const inputs: BoardName[] = roundToSetting.shared
    ? []
    : [
        {
          kind: 'value',
          id: prepRoundToId(group),
          name: roundTo,
          value: roundToShown(roundToSetting),
          unit: 'µL',
          workedOut,
          origin: { type: 'dilutions' },
        },
      ];
  const takenName = [...inputs.map(entry => entry.name), ...specs.map(spec => spec.name)].find(
    name => names.has(nameKey(name))
  );
  const cellsProblem = drugs.map(drug => drug.topCells).find(cells => 'problem' in cells);
  const gap: CalculationGap | undefined = takenName
    ? { problem: `Rename "${takenName}": the ${subject} dilution prep needs that name.` }
    : cellsProblem && 'problem' in cellsProblem
      ? { problem: cellsProblem.problem }
      : missingSharedValue(
          lead.subject,
          volume,
          isPerWell || !!wellVolume,
          assaySetupTitleOf(protocol)
        );
  const lines = specs
    .filter(spec => !names.has(nameKey(spec.name)))
    .map(
      (spec): BoardName => ({
        kind: 'calculation',
        id: spec.id,
        name: spec.name,
        formula: gap ? '' : spec.formula,
        unit: spec.unit,
        workedOut,
        ...(VOLUME_LINES.has(spec.key) && { isVolume: true }),
        ...(INTERMEDIATE_LINES.has(spec.key) && { isIntermediate: true }),
        ...(negativeProblems[spec.key] && { problemIfNegative: negativeProblems[spec.key] }),
        ...(gap ?? (spec.problem !== undefined && { problem: spec.problem })),
      })
    );
  const seriesInputs = drugs.flatMap(drug => seriesInputsOf(drug, workedOut));
  return takenName ? [...seriesInputs, ...lines] : [...seriesInputs, ...inputs, ...lines];
}

function singleNames(
  protocol: Protocol,
  single: SingleDilution,
  names: ReadonlyMap<string, BoardName>,
  kinds: KindIndex
): { entries: BoardName[]; diluentLine: string } {
  const line = (key: PrepLine) => `${single.name} ${PREP_LINES[key]}`;
  const owners = linkOwners(protocol, single, single.subject);
  const shared = (key: SharedPrepKey) => sharedPrepSource(kinds, owners, key)?.entry.name;
  const volume = shared('volumePerWell');
  const wellVolume = shared('totalWellVolume');
  const extra = shared('extra');
  const roundTo = cardRoundTo(kinds);
  const roundsTo =
    (readNumber(roundToShown(roundTo)) ?? 0) > 0
      ? (roundTo.shared?.name ?? `${DEFAULT_ROUND_TO} µL`)
      : '1 µL';
  const stock = stockSource(protocol, single, single.unit, names, kinds);
  const workedOut: WorkedOutGroup = {
    key: single.key,
    subject: single.name,
    title: `Dilution prep for ${single.places.join(', ')}`,
    settings: { type: 'dilutions' },
  };
  const specs: Array<{ key: PrepLine; formula: string; unit?: string; problem?: string }> = [
    { key: 'strength', formula: `${wellVolume} ÷ ${volume}`, unit: FOLD_UNIT },
    { key: 'needed', formula: `${single.wells} × ${volume}${extra ? ` × (1 + ${extra})` : ''}` },
    { key: 'tubeVolume', formula: `round up(${line('needed')}, ${roundsTo})` },
    { key: 'working', formula: `${single.value} ${single.unit} × ${line('strength')}` },
    'formula' in stock
      ? { key: 'stock', formula: stock.formula(line('tubeVolume'), line('working')) }
      : { key: 'stock', formula: '', problem: stock.problem },
    { key: 'tubeDiluent', formula: `${line('tubeVolume')} − ${line('stock')}` },
  ];
  const takenName = specs.map(spec => line(spec.key)).find(name => names.has(nameKey(name)));
  const gap: CalculationGap | undefined = takenName
    ? { problem: `Rename "${takenName}": the ${single.name} dilution prep needs that name.` }
    : missingSharedValue(single.subject, volume, !!wellVolume, assaySetupTitleOf(protocol));
  const entries = specs
    .filter(spec => !names.has(nameKey(line(spec.key))))
    .map(
      (spec): BoardName => ({
        kind: 'calculation',
        id: prepLineId(single, spec.key),
        name: line(spec.key),
        formula: gap ? '' : spec.formula,
        unit: spec.unit ?? '',
        workedOut,
        ...(VOLUME_LINES.has(spec.key) && { isVolume: true }),
        ...(INTERMEDIATE_LINES.has(spec.key) && { isIntermediate: true }),
        ...(spec.key === 'tubeDiluent' && { problemIfNegative: STOCK_TOO_WEAK }),
        ...(gap ?? (spec.problem !== undefined && { problem: spec.problem })),
      })
    );
  return { entries, diluentLine: line('formula' in stock ? 'tubeDiluent' : 'tubeVolume') };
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
  const firstKeys = new Set([...firstRuns(protocol, allRuns).values()].map(run => run.key));
  const groups = dilutionGroups(protocol, board);
  const diluents = runDiluents(
    groups.map(group => group.runs[0]),
    protocol.diluent
  );
  const uses = new Map<string, DiluentTotals>();
  const namingOf = (run: DilutionRun): RunNaming => ({
    tag: tags.get(run.key) ?? '',
    isFirst: firstKeys.has(run.key),
  });
  const groupEntries = groups.flatMap(group => {
    if (group.runs.some(run => !tags.has(run.key))) return [];
    const diluent = diluents.get(group.key);
    if (diluent) {
      const choice = diluentChoice(protocol, diluent);
      const use = uses.get(choice.key) ?? { choice, totals: [] };
      use.totals.push(`${group.subject} ${PREP_LINES.diluentTotal}${namingOf(group.runs[0]).tag}`);
      uses.set(choice.key, use);
    }
    return groupNames(protocol, group, { namingOf, names, kinds, board });
  });
  const singleEntries = singleDilutions(protocol).flatMap(single => {
    const { entries, diluentLine } = singleNames(protocol, single, names, kinds);
    if (protocol.diluent.trim()) {
      const choice = diluentChoice(protocol, protocol.diluent);
      const use = uses.get(choice.key) ?? { choice, totals: [] };
      use.totals.push(diluentLine);
      uses.set(choice.key, use);
    }
    return entries;
  });
  return [...groupEntries, ...singleEntries, ...diluentNeedNames(uses, names)];
}

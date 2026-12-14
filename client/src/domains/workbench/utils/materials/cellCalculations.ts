import { prepLineId } from '../dilutions/dilutionCalculations';
import {
  kindIndex,
  nameKey,
  type BoardKind,
  type KindIndex,
  type SolvedBoard,
  type BoardName,
  type CalculationName,
  type CalculationGap,
  type CalculationResult,
  type WorkedOutGroup,
} from '../formulas/boardCalculation';
import { formatCount } from '../formulas/quantities';
import {
  CELLS_PER_VIAL,
  CELLS_PER_WELL,
  EXTRA,
  LIVE_CELL_CONCENTRATION,
  LIVE_CELLS,
  PLATING_CONCENTRATION,
  SAMPLE_NOUNS,
  TOTAL_NEEDED,
  VOLUME,
  VOLUME_PER_WELL,
  WELLS,
  perLabwareKind,
  type SampleNoun,
  type Term,
  SAMPLE_PLURALS,
} from '../terms/termList';
import { findTerm, findTermOn } from '../terms/termLookup';
import { GENERAL, joinValueName } from '../values/valueNames';

import { cellPartId, CELLS_TO_PREPARE } from './cellCounts';
import { CELLS_PER_ML, cellStock, isFilled, MISSING_CELL_STOCK, missingCount } from './cellStock';
import { instanceListOf } from './instanceLists';
import { CELLS_PER_VIAL_DEFINITION, materialValueId } from './materialCatalog';
import { instanceListName } from './materialInstances';
import { nameWithoutNotes } from './materialLookup';
import { platedCells, soleInstanceOf, type PlatedCells } from './platedCells';

import type { Protocol } from '@odysseus/shared-schemas';

const CELLS = 'cells';
const VOLUME_TO_TAKE = 'Vol. to take';
const CELL_STOCK_TOO_WEAK = 'The stock concentration is below the plating concentration';

interface DilutionNeed {
  formula: string;
  gap: CalculationGap | undefined;
}

function dilutionNeed(
  seriesId: string,
  subject: string,
  dilutionNames: ReadonlyMap<string, BoardName>
): DilutionNeed {
  const [volume, concentration] = (['topVolume', 'topWorking'] as const).map(line =>
    dilutionNames.get(prepLineId({ key: seriesId }, line))
  );
  if (volume?.kind !== 'calculation' || concentration?.kind !== 'calculation') {
    return { formula: '', gap: { problem: `Finish the ${subject} dilution in Dilutions` } };
  }
  const { problem, need } = volume;
  return problem
    ? { formula: '', gap: { problem, ...(need && { need }) } }
    : { formula: `${volume.name} × ${concentration.name}`, gap: undefined };
}

function subjectNames(
  plated: PlatedCells,
  names: ReadonlyMap<string, BoardName>,
  kinds: KindIndex,
  typedKinds: KindIndex,
  dilutionNames: ReadonlyMap<string, BoardName>
): BoardName[] {
  const { subject, material, instance, placements, typedNouns } = plated;
  const instanceList = instanceListName(material);
  const materialName = nameWithoutNotes(material.name);
  const subjectId = (instance ?? material).id;
  const materialOwners = [material.id];
  const owners = [subjectId];
  const kindFor = (term: Term, noun?: SampleNoun): BoardKind => ({
    term: term.key,
    noun,
    owner: subjectId,
  });
  const nouns = SAMPLE_NOUNS.filter(
    noun => typedNouns.includes(noun) || placements.some(placement => placement.noun === noun)
  );
  const isSoleInstance = !!instance && soleInstanceOf(material)?.id === instance.id;
  const typedOwners = isSoleInstance ? [subjectId, material.id] : [subjectId];
  const isTypedOver = [WELLS, CELLS_PER_WELL].some(term =>
    isFilled(findTerm(typedKinds, term, typedOwners))
  );
  const dilutionIds = isTypedOver ? [] : plated.dilutionIds;
  const hasDilution = dilutionIds.length > 0;
  const onlyDiluted = placements.filter(
    placement => hasDilution && placement.undiluted.wells === 0
  );
  const preparedNouns = nouns.filter(noun => !onlyDiluted.some(each => each.noun === noun));
  const isSplit = preparedNouns.length + Number(hasDilution) > 1;
  const typedOwnerName = isSoleInstance ? materialName : subject;
  const id = (part: string) => cellPartId(plated, part);
  const filled = (term: Term) => {
    const entry = findTerm(kinds, term, owners);
    return isFilled(entry) ? entry.name : undefined;
  };
  const group: WorkedOutGroup = {
    key: id('group'),
    subject,
    title: CELLS_TO_PREPARE,
    settings: { type: 'materials' },
  };
  const inputs: BoardName[] = [];
  const calculations: CalculationName[] = [];
  const input = (
    inputId: string,
    name: string,
    value: string,
    unit: string,
    kindOf?: BoardKind
  ) => {
    inputs.push({
      kind: 'value',
      id: inputId,
      name,
      value,
      unit,
      workedOut: group,
      ...(kindOf && { kindOf }),
    });
    return name;
  };
  const addCalculation = (
    part: string,
    name: string,
    expr: string,
    unit: string,
    gap?: CalculationGap | Pick<CalculationName, 'problemIfNegative'>,
    kindOf?: BoardKind
  ) =>
    calculations.push({
      kind: 'calculation',
      id: id(part),
      name,
      formula: expr,
      unit,
      workedOut: group,
      ...gap,
      ...(kindOf && { kindOf }),
    });

  const extra = findTerm(kinds, EXTRA, [...owners, ...materialOwners, GENERAL])?.name;
  const typedFrom = (term: Term, noun: SampleNoun) => {
    const entry = (isSplit ? findTermOn : findTerm)(typedKinds, term, typedOwners, noun);
    return entry?.kind === 'value' && isFilled(entry) ? entry.name : undefined;
  };
  const placedWhere = (noun: SampleNoun) =>
    noun === 'well'
      ? 'on the plate'
      : `in ${noun === 'sample' ? 'all' : 'the'} ${SAMPLE_PLURALS[noun]}`;
  const countWells = (noun: SampleNoun, inputId: string, count: number) => {
    const name = `${subject} ${SAMPLE_PLURALS[noun]}`;
    if (names.has(nameKey(name))) return;
    inputs.push({
      kind: 'count',
      id: inputId,
      name,
      count,
      workedOut: group,
      kindOf: kindFor(WELLS, noun),
    });
  };
  const prepFor = (noun: SampleNoun) => {
    const placement = placements.find(candidate => candidate.noun === noun);
    const prepared = hasDilution ? placement?.undiluted : placement;
    const isBesideDilution = !!placement && prepared?.wells !== placement.wells;
    const word = (term: Term) => perLabwareKind(term, noun).word;
    const find = (term: Term, from: readonly string[]) =>
      (isSplit ? findTermOn(kinds, term, from, noun) : findTerm(kinds, term, from, noun))?.name;
    const plural = SAMPLE_PLURALS[noun];
    const others = isBesideDilution ? `other ${plural}` : plural;
    const forThem = isSplit ? ` for the ${others}` : '';
    const part = (name: string) => (isSplit ? `${name}:${noun}` : name);
    const typedWells = typedFrom(WELLS, noun);
    const typedPerWell = typedFrom(CELLS_PER_WELL, noun);

    const wellsName = typedWells ?? `${subject} ${plural}`;
    if (placement && !typedWells) countWells(noun, id(part('wells')), placement.wells);
    const [onlyPerWell] = prepared?.perWell ?? [];
    const perWell =
      typedPerWell ??
      (prepared?.perWell.size === 1
        ? (find(CELLS_PER_WELL, owners) ??
          input(
            id(part('per-well')),
            joinValueName(subject, word(CELLS_PER_WELL)),
            String(onlyPerWell),
            CELLS,
            kindFor(CELLS_PER_WELL, noun)
          ))
        : undefined);
    const perWellName = joinValueName(typedOwnerName, word(CELLS_PER_WELL));
    const perWellProblem: CalculationGap | undefined = perWell
      ? undefined
      : placement
        ? { problem: `${word(CELLS_PER_WELL)} differ between ${plural}` }
        : { problem: `Needs "${perWellName}" in Values`, need: perWellName };
    const volume = find(VOLUME_PER_WELL, [...owners, ...materialOwners]);

    const cellsPlaced = `${subject} cells ${isBesideDilution ? `in the ${others}` : placedWhere(noun)}`;
    const isCounted = prepared && !typedWells && !typedPerWell;
    if (isCounted) {
      input(id(part('plated')), cellsPlaced, String(prepared.cells), CELLS);
    } else {
      addCalculation(
        part('plated'),
        cellsPlaced,
        perWell ? `${wellsName} × ${perWell}` : '',
        CELLS,
        perWellProblem
      );
    }

    const needed = `${joinValueName(subject, TOTAL_NEEDED.word)}${forThem}`;
    addCalculation(
      part('needed'),
      needed,
      extra ? `${cellsPlaced} × (1 + ${extra})` : cellsPlaced,
      CELLS,
      undefined,
      isSplit ? undefined : kindFor(TOTAL_NEEDED)
    );
    const plating = `${joinValueName(subject, PLATING_CONCENTRATION.word)}${forThem}`;
    const platingProblem: CalculationGap | undefined =
      perWellProblem ??
      (!volume
        ? {
            problem: `Needs "${word(VOLUME_PER_WELL)}" in Values, the volume of cells added to each ${noun}`,
            need: joinValueName(materialName, word(VOLUME_PER_WELL)),
          }
        : undefined);
    addCalculation(
      part('plating'),
      plating,
      platingProblem ? '' : `${perWell} ÷ ${volume}`,
      CELLS_PER_ML,
      platingProblem,
      isSplit ? undefined : kindFor(PLATING_CONCENTRATION)
    );
    return { forThem, part, needed, plating, platingProblem };
  };
  const preps = preparedNouns.map(prepFor);
  for (const { noun, wells, cells } of onlyDiluted) {
    const part = (name: string) => id(nouns.length > 1 ? `${name}:${noun}` : name);
    countWells(noun, part('wells'), wells);
    input(part('plated'), `${subject} cells ${placedWhere(noun)}`, String(cells), CELLS);
  }

  const needed = joinValueName(subject, TOTAL_NEEDED.word);
  const dilutionNeeds = dilutionIds.map(seriesId => dilutionNeed(seriesId, subject, dilutionNames));
  if (isSplit || hasDilution) {
    const gap = dilutionNeeds.find(each => each.gap)?.gap;
    addCalculation(
      'needed',
      needed,
      gap
        ? ''
        : [...preps.map(prep => prep.needed), ...dilutionNeeds.map(each => each.formula)].join(
            ' + '
          ),
      CELLS,
      gap,
      kindFor(TOTAL_NEEDED)
    );
  }
  const perVialValue = instance?.values[CELLS_PER_VIAL_DEFINITION.key]?.trim();
  const perVial =
    findTerm(kinds, CELLS_PER_VIAL, owners)?.name ??
    (perVialValue
      ? input(
          materialValueId(subjectId, CELLS_PER_VIAL_DEFINITION.key),
          joinValueName(subject, CELLS_PER_VIAL.word),
          perVialValue,
          CELLS,
          kindFor(CELLS_PER_VIAL)
        )
      : undefined);
  const liveCells = filled(LIVE_CELLS);
  const liveConcentration = filled(LIVE_CELL_CONCENTRATION);
  const stock = cellStock(kinds, { material, instance })?.name;

  const isFromVials = !!perVial || (!!instance && instanceListOf(material).isThawedFromVials);
  const isResuspended = isFromVials || (!stock && !!liveCells);
  if (!isResuspended) {
    const missingStock = stock ? undefined : MISSING_CELL_STOCK;
    for (const prep of preps) {
      const suspension = `${subject} suspension to make${prep.forThem}`;
      const stockToTake = `${subject} stock to take${prep.forThem}`;
      addCalculation(
        prep.part('suspension'),
        suspension,
        prep.platingProblem ? '' : `${prep.needed} ÷ ${prep.plating}`,
        '',
        prep.platingProblem
      );
      addCalculation(
        prep.part('stock'),
        stockToTake,
        stock ? `${prep.needed} ÷ ${stock}` : '',
        '',
        missingStock
      );
      addCalculation(
        prep.part('diluent'),
        `${subject} diluent to add${prep.forThem}`,
        stock && !prep.platingProblem ? `${suspension} − ${stockToTake}` : '',
        '',
        missingStock ?? prep.platingProblem ?? { problemIfNegative: CELL_STOCK_TOO_WEAK }
      );
    }
  } else {
    if (isFromVials) {
      addCalculation(
        'vials',
        `${subject} vials to thaw`,
        perVial ? `round up(${needed} ÷ ${perVial})` : '',
        '',
        perVial ? undefined : { problem: `Needs cells per vial in ${instanceList}` }
      );
    }
    const [onlyPrep] = preps;
    if (!isSplit && onlyPrep) {
      const { plating, platingProblem } = onlyPrep;
      addCalculation(
        'resuspend',
        `${subject} resuspend volume`,
        liveCells && !platingProblem ? `${liveCells} ÷ ${plating}` : '',
        '',
        liveCells ? platingProblem : missingCount(LIVE_CELLS, LIVE_CELL_CONCENTRATION, VOLUME)
      );
    }
    for (const prep of isSplit ? preps : []) {
      addCalculation(
        prep.part('take'),
        `${joinValueName(subject, VOLUME_TO_TAKE)}${prep.forThem}`,
        liveConcentration ? `${prep.needed} ÷ ${liveConcentration}` : '',
        '',
        liveConcentration ? undefined : missingCount(LIVE_CELL_CONCENTRATION, LIVE_CELLS, VOLUME)
      );
      addCalculation(
        prep.part('resuspend'),
        `${subject} resuspend volume${prep.forThem}`,
        prep.platingProblem ? '' : `${prep.needed} ÷ ${prep.plating}`,
        '',
        prep.platingProblem
      );
    }
  }
  if (isResuspended || liveCells) {
    addCalculation(
      'left-over',
      `${subject} cells left over`,
      liveCells ? `${liveCells} − ${needed}` : '',
      CELLS,
      liveCells ? undefined : missingCount(LIVE_CELLS, LIVE_CELL_CONCENTRATION, VOLUME)
    );
  }

  const takenName = calculations.map(entry => entry.name).find(name => names.has(nameKey(name)));
  if (!takenName) return [...inputs, ...calculations];
  const problem = `Rename "${takenName}": the cell math for ${subject} needs that name.`;
  return calculations
    .filter(entry => !names.has(nameKey(entry.name)))
    .map(({ need: _need, ...entry }) => ({ ...entry, problem }));
}

export function cellCalculationNames(
  protocol: Protocol,
  taken: readonly BoardName[],
  dilutions: readonly BoardName[],
  board: SolvedBoard
): BoardName[] {
  const names = new Map(taken.map(entry => [nameKey(entry.name), entry]));
  const kinds = kindIndex(taken, false);
  const typedKinds = kindIndex(
    taken.filter(entry => entry.origin?.type === 'values'),
    false
  );
  const dilutionNames = new Map(dilutions.map(entry => [entry.id, entry]));
  return platedCells(protocol, board).flatMap(plated =>
    subjectNames(plated, names, kinds, typedKinds, dilutionNames)
  );
}

function shortfallOf(result: CalculationResult | undefined): string | undefined {
  if (result?.status !== 'ok') return undefined;
  const short = -result.quantity.magnitude;
  return short > 0 ? `Short by ${formatCount(short)} cells` : undefined;
}

export function cellWarnings(board: SolvedBoard): Map<string, string[]> {
  const warnings = new Map<string, string[]>();
  for (const [id, result] of board.results) {
    if (!id.startsWith('cells:') || !id.endsWith(':left-over')) continue;
    const shortfall = shortfallOf(result);
    if (shortfall) warnings.set(id, [shortfall]);
  }
  return warnings;
}

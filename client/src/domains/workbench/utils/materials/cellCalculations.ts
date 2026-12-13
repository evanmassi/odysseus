import { UNIT_REGISTRY, type Protocol } from '@odysseus/shared-schemas';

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
  STOCK_CONCENTRATION,
  TOTAL_CELL_CONCENTRATION,
  TOTAL_NEEDED,
  VIABILITY,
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
import { instanceListOf } from './instanceLists';
import { CELLS_PER_VIAL_DEFINITION, materialValueId } from './materialCatalog';
import { instanceListName } from './materialInstances';
import { nameWithoutNotes } from './materialLookup';
import { platedCells, soleInstanceOf, type PlatedCells } from './platedCells';

const isCellConcentration = (unit: string) =>
  UNIT_REGISTRY.some(entry => entry.id === unit && entry.kind === 'count-conc');
const CELLS = 'cells';
const CELLS_PER_ML = 'cells/mL';
const VOLUME_TO_TAKE = 'Vol. to take';
const CELL_STOCK_TOO_WEAK = 'The stock concentration is below the plating concentration';

const isFilled = (entry: BoardName | undefined): entry is BoardName =>
  !!entry && (entry.kind !== 'value' || !!entry.value.trim());

const missingCount = (count: Term, ...others: Term[]): CalculationGap => ({
  problem: `Needs a live count: ${count.word}, or ${others.map(term => term.word).join(' and ')}`,
});

function subjectNames(
  plated: PlatedCells,
  names: ReadonlyMap<string, BoardName>,
  kinds: KindIndex,
  typedKinds: KindIndex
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
  const isSplit = nouns.length > 1;
  const isSoleInstance = !!instance && soleInstanceOf(material)?.id === instance.id;
  const typedOwners = isSoleInstance ? [subjectId, material.id] : [subjectId];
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
  const prepFor = (noun: SampleNoun) => {
    const placement = placements.find(candidate => candidate.noun === noun);
    const word = (term: Term) => perLabwareKind(term, noun).word;
    const find = (term: Term, from: readonly string[]) =>
      (isSplit ? findTermOn(kinds, term, from, noun) : findTerm(kinds, term, from, noun))?.name;
    const plural = SAMPLE_PLURALS[noun];
    const forThem = isSplit ? ` for the ${plural}` : '';
    const part = (name: string) => (isSplit ? `${name}:${noun}` : name);
    const typedWells = typedFrom(WELLS, noun);
    const typedPerWell = typedFrom(CELLS_PER_WELL, noun);

    const wellsName = typedWells ?? `${subject} ${plural}`;
    if (placement && !typedWells && !names.has(nameKey(wellsName))) {
      inputs.push({
        kind: 'count',
        id: id(part('wells')),
        name: wellsName,
        count: placement.wells,
        workedOut: group,
        kindOf: kindFor(WELLS, noun),
      });
    }
    const [onlyPerWell] = placement?.perWell ?? [];
    const perWell =
      typedPerWell ??
      (placement?.perWell.size === 1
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

    const placed =
      noun === 'well' ? 'on the plate' : `in ${noun === 'sample' ? 'all' : 'the'} ${plural}`;
    const cellsPlaced = `${subject} cells ${placed}`;
    const isCounted = placement && !typedWells && !typedPerWell;
    if (isCounted) {
      input(id(part('plated')), cellsPlaced, String(placement.cells), CELLS);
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
  const preps = nouns.map(prepFor);

  const needed = isSplit ? joinValueName(subject, TOTAL_NEEDED.word) : preps[0].needed;
  if (isSplit) {
    addCalculation(
      'needed',
      needed,
      preps.map(prep => prep.needed).join(' + '),
      CELLS,
      undefined,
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
  const stockEntry = instance ? undefined : findTerm(kinds, STOCK_CONCENTRATION, owners);
  const stock =
    liveConcentration ??
    (stockEntry?.kind === 'value' && stockEntry.value.trim() && isCellConcentration(stockEntry.unit)
      ? stockEntry.name
      : undefined);

  const isFromVials = !!perVial || (!!instance && instanceListOf(material).isThawedFromVials);
  const isResuspended = isFromVials || (!stock && !!liveCells);
  if (!isResuspended) {
    const missingStock = stock
      ? undefined
      : missingCount(LIVE_CELL_CONCENTRATION, TOTAL_CELL_CONCENTRATION, VIABILITY);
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
    if (!isSplit) {
      const [{ plating, platingProblem }] = preps;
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
  board: SolvedBoard
): BoardName[] {
  const names = new Map(taken.map(entry => [nameKey(entry.name), entry]));
  const kinds = kindIndex(taken, false);
  const typedKinds = kindIndex(
    taken.filter(entry => entry.origin?.type === 'values'),
    false
  );
  return platedCells(protocol, board).flatMap(plated =>
    subjectNames(plated, names, kinds, typedKinds)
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

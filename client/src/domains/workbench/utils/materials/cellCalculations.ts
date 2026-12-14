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
import { GENERAL, joinValueName, lowerLead, upperLead } from '../values/valueNames';

import { cellPartId, CELLS_TO_PREPARE } from './cellCounts';
import { CELLS_PER_ML, cellStock, isFilled, MISSING_CELL_STOCK, missingCount } from './cellStock';
import { instanceListOf } from './instanceLists';
import { CELLS_PER_VIAL_DEFINITION, materialValueId } from './materialCatalog';
import { instanceListName } from './materialInstances';
import { nameWithoutNotes } from './materialLookup';
import {
  densitiesOf,
  platedCells,
  soleInstanceOf,
  type CellDensity,
  type PlatedCells,
} from './platedCells';

import type { Protocol } from '@odysseus/shared-schemas';

const CELLS = 'cells';
const VOLUME_TO_TAKE = 'Vol. to take';
const SUSPENSION_TO_MAKE = 'suspension to make';
const STOCK_TO_TAKE = 'stock to take';
const DILUENT_TO_ADD = 'diluent to add';
const RESUSPEND_VOLUME = 'resuspend volume';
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
  const isSplitByNoun = preparedNouns.length + Number(hasDilution) > 1;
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
  const isNamed = (name: string) => names.has(nameKey(name));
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
  const countWells = (inputId: string, name: string, count: number, kindOf?: BoardKind) => {
    if (!isNamed(name)) {
      inputs.push({
        kind: 'count',
        id: inputId,
        name,
        count,
        workedOut: group,
        ...(kindOf && { kindOf }),
      });
    }
    return name;
  };
  const addCalculation = (
    part: string,
    name: string,
    formula: string,
    unit: string,
    more: Partial<CalculationName> = {}
  ) =>
    calculations.push({
      kind: 'calculation',
      id: id(part),
      name,
      formula,
      unit,
      workedOut: group,
      ...more,
    });

  const extra = findTerm(kinds, EXTRA, [...owners, ...materialOwners, GENERAL])?.name;
  const withExtra = (formula: string) => (extra ? `${formula} × (1 + ${extra})` : formula);
  const typedFrom = (term: Term, noun: SampleNoun) => {
    const entry = (isSplitByNoun ? findTermOn : findTerm)(typedKinds, term, typedOwners, noun);
    return entry?.kind === 'value' && isFilled(entry) ? entry.name : undefined;
  };
  const placedWhere = (noun: SampleNoun) =>
    noun === 'well'
      ? 'on the plate'
      : `in ${noun === 'sample' ? 'all' : 'the'} ${SAMPLE_PLURALS[noun]}`;

  const placeOn = (noun: SampleNoun) => {
    const placement = placements.find(candidate => candidate.noun === noun);
    const prepared = hasDilution ? placement?.undiluted : placement;
    const isBesideDilution = !!placement && prepared?.wells !== placement.wells;
    const plural = SAMPLE_PLURALS[noun];
    const part = (name: string) => id(isSplitByNoun ? `${name}:${noun}` : name);
    const typedWells = typedFrom(WELLS, noun);
    const typedPerWell = typedFrom(CELLS_PER_WELL, noun);
    const isCounted = !!prepared && !typedWells && !typedPerWell;
    const others = isBesideDilution ? `other ${plural}` : plural;
    const cellsPlaced = `${subject} cells ${isBesideDilution ? `in the ${others}` : placedWhere(noun)}`;
    if (placement && !typedWells) {
      countWells(part('wells'), `${subject} ${plural}`, placement.wells, kindFor(WELLS, noun));
    }
    if (isCounted) input(part('plated'), cellsPlaced, String(prepared.cells), CELLS);
    const densities = prepared ? densitiesOf(prepared) : [];
    return {
      noun,
      placement,
      plural,
      others,
      cellsPlaced,
      typedWells,
      typedPerWell,
      isCounted,
      densities,
      tubes: isCounted && densities.length > 1 ? densities : [undefined],
    };
  };
  const places = preparedNouns.map(placeOn);
  const tubeCount = places.reduce((count, place) => count + place.tubes.length, 0);
  const isSplit = tubeCount + Number(hasDilution) > 1;
  const inWholeRow = (column: string) =>
    isSplit
      ? { tableCell: { row: 'all', rowLabel: `All ${subject}`, isTotal: true, column } }
      : undefined;

  const prepFor = (place: (typeof places)[number], density: CellDensity | undefined) => {
    const { noun, placement, plural, others, cellsPlaced, typedWells, typedPerWell } = place;
    const word = (term: Term) => perLabwareKind(term, noun).word;
    const find = (term: Term, from: readonly string[]) =>
      (isSplitByNoun ? findTermOn(kinds, term, from, noun) : findTerm(kinds, term, from, noun))
        ?.name;
    const perWellLabel = word(CELLS_PER_WELL);
    const at = density ? ` at ${density.text}` : '';
    const forThem = isSplit ? ` for the ${others}${at}` : '';
    const part = (name: string) =>
      density ? `${name}:${noun}:${density.text}` : isSplit ? `${name}:${noun}` : name;
    const onlyDensity = density ?? (place.densities.length === 1 ? place.densities[0] : undefined);
    const counted = place.isCounted ? onlyDensity : undefined;
    const row = {
      row: part('row'),
      rowLabel: counted ? `${counted.text} ${lowerLead(perWellLabel)}` : upperLead(plural),
      ...(counted && { rowNote: `${counted.wells} ${counted.wells === 1 ? noun : plural}` }),
    };
    const inRow = (column: string) => (isSplit ? { tableCell: { ...row, column } } : undefined);

    const wellsName = density
      ? countWells(id(part('wells')), `${subject} ${plural}${at}`, density.wells)
      : (typedWells ?? `${subject} ${plural}`);
    const countedPerWell = () => {
      if (!onlyDensity) return undefined;
      const name = `${joinValueName(subject, perWellLabel)}${at}`;
      const addInput = (kindOf?: BoardKind) =>
        input(id(part('per-well')), name, String(onlyDensity.perWell), CELLS, kindOf);
      if (density) return isNamed(name) ? name : addInput();
      return find(CELLS_PER_WELL, owners) ?? addInput(kindFor(CELLS_PER_WELL, noun));
    };
    const perWell = typedPerWell ?? countedPerWell();
    const typedPerWellName = joinValueName(typedOwnerName, perWellLabel);
    const perWellProblem: CalculationGap | undefined = perWell
      ? undefined
      : placement
        ? { problem: `${perWellLabel} differ between ${plural}` }
        : { problem: `Needs "${typedPerWellName}" in Values`, need: typedPerWellName };
    const volume = find(VOLUME_PER_WELL, [...owners, ...materialOwners]);

    const wellsTimesCells = perWell ? `${wellsName} × ${perWell}` : '';
    if (!place.isCounted) {
      addCalculation(part('plated'), cellsPlaced, wellsTimesCells, CELLS, {
        ...perWellProblem,
        ...inRow('Cells'),
      });
    }
    const needed = `${joinValueName(subject, TOTAL_NEEDED.word)}${forThem}`;
    addCalculation(
      part('needed'),
      needed,
      withExtra(density ? wellsTimesCells : cellsPlaced),
      CELLS,
      {
        ...(!isSplit && { kindOf: kindFor(TOTAL_NEEDED) }),
        ...inRow(TOTAL_NEEDED.word),
      }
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
      {
        ...platingProblem,
        ...(!isSplit && { kindOf: kindFor(PLATING_CONCENTRATION) }),
        ...inRow(PLATING_CONCENTRATION.word),
      }
    );
    return { forThem, part, inRow, needed, plating, platingProblem };
  };
  const preps = places.flatMap(place => place.tubes.map(density => prepFor(place, density)));
  for (const { noun, wells, cells } of onlyDiluted) {
    const part = (name: string) => id(nouns.length > 1 ? `${name}:${noun}` : name);
    countWells(part('wells'), `${subject} ${SAMPLE_PLURALS[noun]}`, wells, kindFor(WELLS, noun));
    input(part('plated'), `${subject} cells ${placedWhere(noun)}`, String(cells), CELLS);
  }

  const needed = joinValueName(subject, TOTAL_NEEDED.word);
  if (isSplit || hasDilution) {
    const dilutionNeeds = dilutionIds.map(seriesId =>
      dilutionNeed(seriesId, subject, dilutionNames)
    );
    const gap = dilutionNeeds.find(each => each.gap)?.gap;
    const neededDiluted = `${needed} for the dilution`;
    const diluted = dilutionNeeds.map(each => each.formula).join(' + ');
    if (isSplit && hasDilution) {
      addCalculation('needed:dilution', neededDiluted, gap ? '' : diluted, CELLS, {
        ...gap,
        tableCell: { row: 'dilution', rowLabel: 'Dilution', column: TOTAL_NEEDED.word },
      });
    }
    const parts = [
      ...preps.map(prep => prep.needed),
      ...(hasDilution ? [isSplit ? neededDiluted : diluted] : []),
    ];
    addCalculation('needed', needed, gap ? '' : parts.join(' + '), CELLS, {
      ...gap,
      kindOf: kindFor(TOTAL_NEEDED),
      ...inWholeRow(TOTAL_NEEDED.word),
    });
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
    const stockToTake = `${subject} ${STOCK_TO_TAKE}`;
    for (const { part, forThem, inRow, needed: cells, plating, platingProblem } of preps) {
      const suspension = `${subject} ${SUSPENSION_TO_MAKE}${forThem}`;
      const taken = `${stockToTake}${forThem}`;
      addCalculation(
        part('suspension'),
        suspension,
        platingProblem ? '' : `${cells} ÷ ${plating}`,
        '',
        { ...platingProblem, ...inRow(upperLead(SUSPENSION_TO_MAKE)) }
      );
      addCalculation(part('stock'), taken, stock ? `${cells} ÷ ${stock}` : '', '', {
        ...missingStock,
        ...inRow(upperLead(STOCK_TO_TAKE)),
      });
      const tooWeak = { problemIfNegative: `${CELL_STOCK_TOO_WEAK}${forThem}` };
      addCalculation(
        part('diluent'),
        `${subject} ${DILUENT_TO_ADD}${forThem}`,
        stock && !platingProblem ? `${suspension} − ${taken}` : '',
        '',
        {
          ...(missingStock ?? platingProblem ?? tooWeak),
          ...inRow(upperLead(DILUENT_TO_ADD)),
        }
      );
    }
    if (isSplit && preps.length) {
      addCalculation('stock', stockToTake, stock ? `${needed} ÷ ${stock}` : '', '', {
        ...missingStock,
        ...inWholeRow(upperLead(STOCK_TO_TAKE)),
      });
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
        `${subject} ${RESUSPEND_VOLUME}`,
        liveCells && !platingProblem ? `${liveCells} ÷ ${plating}` : '',
        '',
        liveCells ? platingProblem : missingCount(LIVE_CELLS, LIVE_CELL_CONCENTRATION, VOLUME)
      );
    }
    if (isSplit && preps.length) {
      const volumeToTake = joinValueName(subject, VOLUME_TO_TAKE);
      const missingLive = liveConcentration
        ? undefined
        : missingCount(LIVE_CELL_CONCENTRATION, LIVE_CELLS, VOLUME);
      const holding = (cells: string) =>
        liveConcentration ? `${cells} ÷ ${liveConcentration}` : '';
      for (const { part, forThem, inRow, needed: cells, plating, platingProblem } of preps) {
        addCalculation(part('take'), `${volumeToTake}${forThem}`, holding(cells), '', {
          ...missingLive,
          ...inRow(VOLUME_TO_TAKE),
        });
        addCalculation(
          part('resuspend'),
          `${subject} ${RESUSPEND_VOLUME}${forThem}`,
          platingProblem ? '' : `${cells} ÷ ${plating}`,
          '',
          { ...platingProblem, ...inRow(upperLead(RESUSPEND_VOLUME)) }
        );
      }
      addCalculation('take', volumeToTake, holding(needed), '', {
        ...missingLive,
        ...inWholeRow(VOLUME_TO_TAKE),
      });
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

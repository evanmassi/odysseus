import {
  type MaterialItem,
  type Protocol,
  type ValueRow,
  normalizeMaterialKey,
} from '@odysseus/shared-schemas';

import { prepLineId, sharedPrepSource } from '../dilutions/dilutionCalculations';
import { dilutionRuns, firstRuns, runTags, type DilutionRun } from '../dilutions/dilutionRuns';
import { STOCK_FIELD } from '../dilutions/dilutionStock';
import { isSameNumber } from '../dilutions/seriesMatching';
import { seriesNumbers, type SeriesNumber } from '../dilutions/seriesNumbers';
import { nameKey } from '../formulas/boardCalculation';
import { calculationAnswerText } from '../formulas/nameDisplay';
import { FOLD_UNIT } from '../formulas/quantities';
import { workingText } from '../formulas/workingTree';
import {
  cellPartId,
  CELL_COUNTS,
  CELLS_TO_PREPARE,
  countId,
  countName,
  countNumberText,
  countSubjects,
  countValues,
  countWorking,
  solveCounts,
  type CountSubject,
} from '../materials/cellCounts';
import {
  CELL_COUNT_FIELDS,
  MATERIAL_GROUPS,
  UNSORTED_GROUP,
  type CellCount,
  fieldLabel,
  isMaterialValue,
  materialFields,
  materialGroup,
  materialValueId,
} from '../materials/materialCatalog';
import {
  findInstance,
  instanceSubjectNames,
  instancesIn,
  instanceValueFields,
  type KnownInstanceMatch,
} from '../materials/materialInstances';
import {
  displayNameOf,
  findMaterial,
  findNamed,
  listedMaterials,
  setAsideIdsOf,
  REMOVED_FROM_MATERIALS,
} from '../materials/materialLookup';
import {
  finalConcentrationName,
  mixConcentrationName,
  mixFinalId,
  recipeAmountId,
  recipeFinalId,
  recipePlacements,
  type RecipePlacement,
} from '../materials/materialRecipeCalculations';
import { namedTarget, plateMaterialOf } from '../materials/plateLinks';
import { isOneOfSeveralPlates, PLATE_TOTAL_LEAD, plateCountName } from '../plateMap/plateMapNames';
import { labwareTitle } from '../plateMap/plateMapTabs';
import { plateSwatches, type PlateSwatch } from '../plateMap/plateSwatches';
import { ownSeriesValue } from '../plateMap/seriesValues';
import {
  DILUTION_VOLUME_PER_WELL,
  MIX_CONCENTRATION,
  TOTAL_WELL_VOLUME,
  perLabwareKind,
  SAMPLE_NOUNS,
  VOLUME_PER_WELL,
  WELLS,
  type SampleNoun,
} from '../terms/termList';
import {
  findTerm,
  findTermOn,
  isSpellingOf,
  perSampleNounOf,
  sampleNounsOf,
} from '../terms/termLookup';

import { canRemovePlateRow, plateValueRows, type PlateValueRow } from './plateValueRows';
import { linkedValueOf, materialValueOf, valueRowName, type LinkedValue } from './valueEdits';
import { assaySetupTitleOf, columnKey, joinValueName, lowerLead, upperLead } from './valueNames';
import { countSource, isCellCountSource, type ValueSource } from './valueSources';
import { fieldPlace } from './valueUnits';

import type { ValueNeed } from './valueNeeds';
import type { RoutedValue } from './valueRouting';
import type { BoardName, CalculationResult, SolvedBoard } from '../formulas/boardCalculation';

export type ValueOrigin = 'typed' | 'plate' | 'materials' | 'dilutions' | 'worked';

type ValueCellLink =
  | { kind: 'saved'; source: ValueSource }
  | { kind: 'wells' }
  | { kind: 'need'; routed: RoutedValue }
  | { kind: 'worked' };

export const cellSource = ({ linkedTo }: ValueCell): ValueSource | undefined =>
  linkedTo.kind === 'saved' ? linkedTo.source : undefined;

export interface ValueCell {
  id: string;
  nameId: string;
  columnKey: string;
  label: string;
  fullName: string;
  value: string;
  unit: string;
  units: readonly string[] | undefined;
  isEditable: boolean;
  canRemove: boolean;
  note: string;
  neededFor: readonly string[];
  origin: ValueOrigin;
  linkedTo: ValueCellLink;
  workedValue?: string;
  isMismatched?: boolean;
}

export type ValueRowStatus = 'current' | 'setAside' | 'removed';

type ValueRowRail =
  | { place: 'none' }
  | { place: 'start' | 'middle' | 'end'; color: string | undefined };

export interface ValueTableRow {
  id: string;
  name: string;
  shownName: string;
  valueRow: ValueRow | undefined;
  material: MaterialItem | undefined;
  status: ValueRowStatus;
  swatch: PlateSwatch | undefined;
  isSubRow: boolean;
  rail: ValueRowRail;
  cells: ValueCell[];
  addableColumns: readonly string[];
}

export interface ValueTableColumn {
  key: string;
  label: string;
  origin: ValueOrigin;
}

export interface ValueTableGroup {
  key: string;
  label: string;
  columns: ValueTableColumn[];
  rows: ValueTableRow[];
}

interface ValueTableSources {
  materials: ReadonlyMap<string, MaterialItem>;
  board: SolvedBoard;
  needs: readonly ValueNeed[];
  unsortedNames: readonly string[];
}

interface RowDraft extends ValueTableRow {
  groupKey: string;
  subRows: Map<string, ValueTableRow>;
}

const MIX_GROUP = { key: 'mix', label: 'Mixes' };
const PLATE_GROUP_KEY = 'supplies';
const ORIGIN_RANK: Record<ValueOrigin, number> = {
  typed: 0,
  plate: 1,
  dilutions: 1,
  materials: 2,
  worked: 3,
};
const NOT_NEEDED: readonly string[] = [];
const COUNT_RANK = -1;
const SHOWN_COUNTS: readonly CellCount[] = CELL_COUNTS.filter(count => count !== 'totalCells');

function missingCount(
  subject: CountSubject,
  board: SolvedBoard,
  isKnown: (count: CellCount) => boolean
): CellCount | undefined {
  const hasFailed = (id: string) => board.results.get(id)?.status === 'error';
  const failed = (part: string) => hasFailed(cellPartId(subject, part));
  const isDilutionShort = subject.dilutionIds.some(key => hasFailed(prepLineId({ key }, 'stock')));
  const isLiveNeeded = failed('stock') || failed('take') || isDilutionShort;
  if (isLiveNeeded && !isKnown('liveConcentration')) return 'liveConcentration';
  if (failed('resuspend') && !isKnown('liveCells')) return 'liveCells';
  return undefined;
}

const countLabel = (noun: SampleNoun) => perLabwareKind(WELLS, noun).word;
const SAMPLES_COLUMN = columnKey(countLabel('sample'));
const wellVolumeOnARow = (assaySetupTitle: string) =>
  `Not used: the math reads ${TOTAL_WELL_VOLUME.word} from ${assaySetupTitle}, the same for every well`;

const PLATES_ROW_NAME = 'Plates';

export const canAddToRow = (
  row: Pick<ValueTableRow, 'isSubRow' | 'valueRow' | 'material'>
): boolean => !row.isSubRow && (row.valueRow !== undefined || row.material !== undefined);

const materialCell = (
  id: string,
  { material, field, value, unit, units, label, name }: LinkedValue,
  source: ValueSource
): ValueCell => ({
  id,
  nameId: materialValueId(material.id, field.key),
  columnKey: columnKey(label),
  label,
  fullName: name,
  value,
  unit,
  units,
  isEditable: true,
  canRemove: true,
  note: '',
  neededFor: NOT_NEEDED,
  origin: 'materials',
  linkedTo: { kind: 'saved', source },
});

const instanceCells = (match: KnownInstanceMatch, subject: string): ValueCell[] =>
  instanceValueFields(match).map(field => {
    const { material, instance } = match;
    const id = materialValueId(instance.id, field.key);
    return {
      id,
      nameId: id,
      columnKey: columnKey(field.label),
      label: field.label,
      fullName: joinValueName(subject, field.label),
      value: instance.values[field.key] ?? '',
      ...fieldPlace(instance, field),
      isEditable: true,
      canRemove: false,
      note: '',
      neededFor: NOT_NEEDED,
      origin: 'materials',
      linkedTo: {
        kind: 'saved',
        source: { kind: 'instance', materialId: material.id, instanceId: instance.id, field },
      },
    };
  });

const countCell = (entry: Extract<BoardName, { kind: 'count' }>, label: string): ValueCell => ({
  id: entry.id,
  nameId: entry.id,
  columnKey: columnKey(label),
  label,
  fullName: entry.name,
  value: String(entry.count),
  unit: '',
  units: [],
  isEditable: false,
  canRemove: false,
  note: '',
  neededFor: NOT_NEEDED,
  origin: 'plate',
  linkedTo: { kind: 'wells' },
});

const subjectOwner = (subject: CountSubject) => (subject.instance ?? subject.material).id;

function inheritedVolumeCells(subject: CountSubject, board: SolvedBoard): ValueCell[] {
  const nouns = sampleNounsOf(board.kinds, [subjectOwner(subject)]);
  return nouns.flatMap(noun => inheritedVolumeCell(subject, board, noun, nouns.length > 1));
}

function inheritedVolumeCell(
  subject: CountSubject,
  board: SolvedBoard,
  noun: SampleNoun,
  isSplit: boolean
): ValueCell[] {
  const owners = [subject.material.id];
  const volume = isSplit
    ? findTermOn(board.kinds, VOLUME_PER_WELL, owners, noun)
    : findTerm(board.kinds, VOLUME_PER_WELL, owners, noun);
  if (!subject.isPlated || volume?.kind !== 'value' || !volume.value.trim()) return [];
  const label = perLabwareKind(VOLUME_PER_WELL, noun).word;
  const id = `${cellPartId(subject, 'inherited')}:${label}`;
  return [
    {
      id,
      nameId: volume.id,
      columnKey: columnKey(label),
      label,
      fullName: volume.name,
      value: '',
      workedValue: volume.value,
      unit: volume.unit,
      units: [],
      isEditable: false,
      canRemove: false,
      note: `Set on the ${subject.material.name.trim()} row`,
      neededFor: NOT_NEEDED,
      origin: 'worked',
      linkedTo: { kind: 'worked' },
    },
  ];
}

function dilutionVolumeCell(
  material: MaterialItem,
  shared: BoardName,
  assaySetupTitle: string
): ValueCell {
  return {
    id: `dilution-volume:${material.id}`,
    nameId: shared.id,
    columnKey: columnKey(VOLUME_PER_WELL.word),
    label: VOLUME_PER_WELL.word,
    fullName: shared.name,
    value: '',
    workedValue: shared.kind === 'value' ? shared.value : '',
    unit: shared.kind === 'value' ? shared.unit : '',
    units: [],
    isEditable: false,
    canRemove: false,
    note: `Every dilution's, set as ${DILUTION_VOLUME_PER_WELL.word} in ${assaySetupTitle}`,
    neededFor: NOT_NEEDED,
    origin: 'worked',
    linkedTo: { kind: 'worked' },
  };
}

function seriesCell(number: SeriesNumber, run: DilutionRun, assaySetupTitle: string): ValueCell {
  const { value, unit, counted, isInherited } = number;
  const isTypedOver = !isInherited && counted !== undefined && String(counted) !== value;
  return {
    id: number.id,
    nameId: number.id,
    columnKey: columnKey(number.term.word),
    label: number.term.word,
    fullName: number.name,
    value: isInherited ? '' : value,
    ...(isInherited && { workedValue: value }),
    unit,
    units: number.field === 'top' && !isInherited ? undefined : [],
    isEditable: true,
    canRemove: false,
    note: isInherited
      ? `Every dilution's, set in ${assaySetupTitle}`
      : isTypedOver
        ? `Typed in; ${run.places.join(', ')} counts ${counted}`
        : '',
    neededFor: NOT_NEEDED,
    origin: 'dilutions',
    linkedTo: {
      kind: 'saved',
      source: { kind: 'series', seriesIds: run.seriesIds, field: number.field },
    },
  };
}

function countCells(subject: CountSubject, board: SolvedBoard): ValueCell[] {
  const values = countValues(subject);
  const solved = solveCounts(values);
  const isKnown = (count: CellCount) => solved.readings.has(count);
  const missing = subject.isPlated ? missingCount(subject, board, isKnown) : undefined;
  const needer = [`${CELLS_TO_PREPARE} for ${subject.subject}`];
  const shown = CELL_COUNTS.filter(
    count => SHOWN_COUNTS.includes(count) || solved.readings.get(count)?.isTyped
  );
  return shown.map((count): ValueCell => {
    const field = CELL_COUNT_FIELDS[count];
    const reading = solved.readings.get(count);
    const mismatch = solved.mismatches.get(count);
    const worked = reading && !reading.isTyped ? reading : undefined;
    const id = countId(subject, count);
    return {
      id,
      nameId: id,
      columnKey: columnKey(field.label),
      label: field.label,
      fullName: countName(subject, count),
      value: values[field.key] ?? '',
      unit: field.unit,
      units: [],
      isEditable: true,
      canRemove: false,
      note: mismatch ?? (worked ? `Worked out: ${countWorking(solved, count)}` : ''),
      neededFor: count === missing ? needer : NOT_NEEDED,
      origin: 'materials',
      linkedTo: { kind: 'saved', source: countSource(subject, count) },
      ...(worked && { workedValue: countNumberText(count, worked.value) }),
      ...(mismatch && { isMismatched: true }),
    };
  });
}

function plateSubject(row: PlateValueRow): { subject: string; variant: string; label: string } {
  const { source } = row;
  return source.kind === 'count'
    ? { subject: source.count.subject, variant: '', label: source.count.label }
    : {
        subject: source.amount.subject,
        variant: source.amount.variant,
        label: source.amount.label,
      };
}

function plateCellFields(row: PlateValueRow) {
  const canRemove = canRemovePlateRow(row);
  const { source } = row;
  if (source.kind === 'count') {
    const { count } = source;
    return {
      value: String(count.count),
      unit: '',
      units: [],
      isEditable: false,
      canRemove,
      note: '',
    };
  }
  return {
    value: source.amount.value,
    unit: source.amount.unit,
    units: undefined,
    isEditable: true,
    canRemove,
    note: '',
  };
}

function workedCell(
  id: string,
  fullName: string,
  result: CalculationResult | undefined,
  { label, wellTotal }: RecipePlacement
): ValueCell {
  const isReady = result?.status === 'ok';
  const working = isReady ? workingText(result.working) : '';
  return {
    id,
    nameId: id,
    columnKey: columnKey(label),
    label,
    fullName,
    value: isReady ? calculationAnswerText(result, fullName) : '',
    unit: '',
    units: [],
    isEditable: false,
    canRemove: false,
    note: isReady
      ? `Worked out: ${working}${wellTotal ? ` (${wellTotal})` : ''}`
      : (result?.message ?? ''),
    neededFor: NOT_NEEDED,
    origin: 'worked',
    linkedTo: { kind: 'worked' },
  };
}

function usedInsteadFromMaterials(
  material: MaterialItem,
  ignored: readonly ValueCell[],
  board: SolvedBoard,
  isCounted: boolean
): ValueCell[] {
  const usedIds = new Set(ignored.map(cell => board.names.get(nameKey(cell.fullName))?.id));
  return materialFields(material)
    .filter(
      field =>
        usedIds.has(materialValueId(material.id, field.key)) &&
        isMaterialValue(material, field, isCounted)
    )
    .map(field =>
      materialCell(materialValueId(material.id, field.key), materialValueOf(material, field), {
        kind: 'material',
        materialId: material.id,
        field,
      })
    );
}

const withoutBlanksAlreadyFilled = (cells: readonly ValueCell[]): ValueCell[] => {
  const filled = new Set(cells.filter(cell => cell.value.trim()).map(cell => cell.columnKey));
  return cells.filter(cell => cell.value.trim() || !cell.isEditable || !filled.has(cell.columnKey));
};

function withOneCellPerColumn(
  cells: readonly ValueCell[],
  isIgnored: (cell: ValueCell) => boolean
): ValueCell[] {
  const cellsIn = new Map<string, number>();
  return [...cells]
    .sort((a, b) => Number(isIgnored(a)) - Number(isIgnored(b)))
    .map(cell => {
      const before = cellsIn.get(cell.columnKey) ?? 0;
      cellsIn.set(cell.columnKey, before + 1);
      return before ? { ...cell, columnKey: `${cell.columnKey}|${before + 1}` } : cell;
    });
}

const addableColumnsOf = (
  row: ValueTableRow,
  columns: readonly ValueTableColumn[],
  board: SolvedBoard
): string[] =>
  canAddToRow(row)
    ? columns
        .filter(
          ({ key, label, origin }) =>
            origin === 'typed' &&
            key === columnKey(label) &&
            !row.cells.some(cell => cell.columnKey === key) &&
            !board.names.has(nameKey(joinValueName(row.name, label)))
        )
        .map(column => column.key)
    : [];

interface ColumnDraft {
  label: string;
  origins: Set<ValueOrigin>;
  isCount: boolean;
  at: number;
}

const leadingOrigin = ({ origins }: ColumnDraft): ValueOrigin =>
  [...origins].sort((a, b) => ORIGIN_RANK[a] - ORIGIN_RANK[b])[0];

const columnRankOf = (column: ColumnDraft): number =>
  column.isCount ? COUNT_RANK : ORIGIN_RANK[leadingOrigin(column)];

function orderColumns(rows: readonly ValueTableRow[]): ValueTableColumn[] {
  const columns = new Map<string, ColumnDraft>();
  for (const cell of rows.flatMap(row => row.cells)) {
    const column = columns.get(cell.columnKey) ?? {
      label: cell.label,
      origins: new Set<ValueOrigin>(),
      isCount: false,
      at: columns.size,
    };
    column.origins.add(cell.origin);
    if (cell.linkedTo.kind === 'saved' && isCellCountSource(cell.linkedTo.source)) {
      column.isCount = true;
    }
    columns.set(cell.columnKey, column);
  }
  return [...columns]
    .map(([key, column]) => {
      const { label, origins, at } = column;
      const leading = leadingOrigin(column);
      const origin = leading === 'typed' || origins.size === 1 ? leading : 'worked';
      const first = columns.get(columnKey(label)) ?? column;
      return { key, label, origin, rank: columnRankOf(first), firstAt: first.at, at };
    })
    .sort((a, b) => a.rank - b.rank || a.firstAt - b.firstAt || a.at - b.at)
    .map(({ key, label, origin }) => ({ key, label, origin }))
    .reduce<ValueTableColumn[]>(withContainerTogether, []);
}

function containerOf(label: string): { noun: SampleNoun; isCount: boolean } | undefined {
  const key = columnKey(label);
  const counted = SAMPLE_NOUNS.find(noun => columnKey(countLabel(noun)) === key);
  if (counted) return { noun: counted, isCount: true };
  const noun = perSampleNounOf(label);
  return noun && { noun, isCount: false };
}

function withContainerTogether(
  placed: ValueTableColumn[],
  column: ValueTableColumn,
  _at: number,
  all: readonly ValueTableColumn[]
): ValueTableColumn[] {
  if (placed.includes(column)) return placed;
  const container = containerOf(column.label);
  if (!container) return [...placed, column];
  const members = all.filter(candidate => containerOf(candidate.label)?.noun === container.noun);
  const isCount = (candidate: ValueTableColumn) => !!containerOf(candidate.label)?.isCount;
  return [
    ...placed,
    ...members.filter(isCount),
    ...members.filter(candidate => !isCount(candidate)),
  ];
}

const TAG_SEPARATOR = ' · ';

function withAmountsUnderTheirName(subRows: readonly ValueTableRow[]): ValueTableRow[] {
  const names = new Set(subRows.map(({ name }) => name));
  const ownerOf = ({ name }: ValueTableRow) => {
    const [owner] = name.split(TAG_SEPARATOR);
    return owner !== name && names.has(owner) ? owner : undefined;
  };
  return subRows
    .filter(row => !ownerOf(row))
    .flatMap(row => [row, ...subRows.filter(other => ownerOf(other) === row.name)]);
}

function groupOrder(key: string): number {
  if (key === UNSORTED_GROUP) return MATERIAL_GROUPS.length + 2;
  if (key === MIX_GROUP.key) return MATERIAL_GROUPS.length + 1;
  const known = MATERIAL_GROUPS.findIndex(group => group.key === key);
  return known === -1 ? MATERIAL_GROUPS.length : known;
}

function groupLabel(key: string): string {
  if (key === MIX_GROUP.key) return MIX_GROUP.label;
  return materialGroup(key).label;
}

export function buildValueTable(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'series' | 'values'>,
  { materials, board, needs, unsortedNames }: ValueTableSources
): ValueTableGroup[] {
  const { values } = protocol;
  const plates = protocol.plateMaps;
  const matches = instancesIn(protocol);
  const subjects = countSubjects(protocol, board);
  const countedIds = new Set(subjects.map(subject => subject.material.id));
  const unsorted = new Set(unsortedNames.map(normalizeMaterialKey));
  const allMaterials = [...materials.values()].filter(material => material.name.trim());
  const listed = listedMaterials(protocol);
  const setAsideIds = setAsideIdsOf(protocol.materials.items);
  const swatchOf = plateSwatches(protocol, board);

  const rows: RowDraft[] = [];
  const rowByMaterial = new Map<string, RowDraft>();

  const draftRow = (
    id: string,
    name: string,
    groupKey: string,
    fields: Pick<ValueTableRow, 'valueRow' | 'material' | 'status'>
  ): RowDraft => {
    const row: RowDraft = {
      id,
      name,
      shownName: fields.material ? displayNameOf(fields.material) : name,
      groupKey,
      swatch: swatchOf(name),
      rail: { place: 'none' },
      isSubRow: false,
      cells: [],
      addableColumns: [],
      subRows: new Map(),
      ...fields,
    };
    rows.push(row);
    return row;
  };

  for (const valueRow of values.rows) {
    const material = 'materialId' in valueRow ? materials.get(valueRow.materialId) : undefined;
    const status: ValueRowStatus = !('materialId' in valueRow)
      ? 'current'
      : !material
        ? 'removed'
        : setAsideIds.has(material.id)
          ? 'setAside'
          : 'current';
    const groupKey = 'mixName' in valueRow ? MIX_GROUP.key : (material?.group ?? UNSORTED_GROUP);
    const row = draftRow(valueRow.id, valueRowName(valueRow, materials), groupKey, {
      valueRow,
      material,
      status,
    });
    if (material) rowByMaterial.set(material.id, row);
  }

  const rowForMaterial = (material: MaterialItem): RowDraft => {
    const existing = rowByMaterial.get(material.id);
    if (existing) return existing;
    const row = draftRow(`material:${material.id}`, material.name.trim(), material.group, {
      valueRow: undefined,
      material,
      status: setAsideIds.has(material.id) ? 'setAside' : 'current',
    });
    rowByMaterial.set(material.id, row);
    return row;
  };

  const tableRowsById = new Map(rows.map(row => [row.id, row]));
  const mixRows = rows.filter(row => row.valueRow && 'mixName' in row.valueRow);
  for (const item of values.items) {
    const row = item.row ? tableRowsById.get(item.row) : undefined;
    if (!row) continue;
    const linked = linkedValueOf(values, item, materials);
    if ('materialField' in item) {
      if (
        !linked ||
        !isMaterialValue(linked.material, linked.field, countedIds.has(linked.material.id))
      ) {
        continue;
      }
      row.cells.push(materialCell(item.id, linked, { kind: 'item', itemId: item.id }));
      continue;
    }
    row.cells.push({
      id: item.id,
      nameId: item.id,
      columnKey: columnKey(item.name),
      label: item.name.trim(),
      fullName: joinValueName(row.name, item.name),
      value: item.value,
      unit: item.unit,
      units: undefined,
      isEditable: true,
      canRemove: true,
      note: isSpellingOf(item.name, TOTAL_WELL_VOLUME.word)
        ? wellVolumeOnARow(assaySetupTitleOf(protocol))
        : '',
      neededFor: NOT_NEEDED,
      origin: 'typed',
      linkedTo: { kind: 'saved', source: { kind: 'item', itemId: item.id } },
    });
  }

  const platesBySubject = new Map<string, Set<string>>();
  const plateRowsByPlate = plates.map(plateMap => {
    const plateRows = plateValueRows(plateMap);
    for (const row of plateRows) {
      const key = normalizeMaterialKey(plateSubject(row).subject);
      if (key) platesBySubject.set(key, (platesBySubject.get(key) ?? new Set()).add(plateMap.id));
    }
    return { plateMap, plateRows };
  });

  const subRowOf = (parent: RowDraft, name: string, shownName = name): ValueTableRow => {
    const key = normalizeMaterialKey(name);
    const existing = parent.subRows.get(key);
    if (existing) return existing;
    const row: ValueTableRow = {
      id: `${parent.id}|${key}`,
      name,
      shownName,
      valueRow: undefined,
      material: undefined,
      status: 'current',
      swatch: undefined,
      rail: { place: 'none' },
      isSubRow: true,
      cells: [],
      addableColumns: [],
    };
    parent.subRows.set(key, row);
    return row;
  };

  for (const subject of subjects) {
    const owner = rowForMaterial(subject.material);
    const row = subject.instance ? subRowOf(owner, subject.instance.name.trim()) : owner;
    const taken = new Set(row.cells.map(cell => cell.columnKey));
    const cells = [
      ...countCells(subject, board),
      ...(subject.instance ? inheritedVolumeCells(subject, board) : []),
    ];
    row.cells.push(...cells.filter(cell => !taken.has(cell.columnKey) || cell.value.trim()));
  }

  const subjectNameOf = instanceSubjectNames(protocol);
  for (const match of matches) {
    const cells = instanceCells(match, subjectNameOf(match));
    if (!cells.length) continue;
    subRowOf(rowForMaterial(match.material), match.instance.name.trim()).cells.push(...cells);
  }

  const platesRow = isOneOfSeveralPlates(plates)
    ? draftRow('plates', PLATES_ROW_NAME, PLATE_GROUP_KEY, {
        valueRow: undefined,
        material: undefined,
        status: 'current',
      })
    : undefined;
  for (const entry of platesRow ? board.ids.values() : []) {
    if (entry.kind === 'count' && entry.id.startsWith(PLATE_TOTAL_LEAD)) {
      platesRow?.cells.push(countCell(entry, entry.name));
    }
  }

  for (const { plateMap, plateRows } of plateRowsByPlate) {
    const plateMaterial = platesRow ? undefined : plateMaterialOf(plateMap, plates, allMaterials);
    const plateRow =
      platesRow ??
      (plateMaterial
        ? rowForMaterial(plateMaterial)
        : draftRow(`plate:${plateMap.id}`, labwareTitle(plateMap), PLATE_GROUP_KEY, {
            valueRow: undefined,
            material: undefined,
            status: 'current',
          }));
    const countRow = platesRow ? subRowOf(platesRow, labwareTitle(plateMap)) : plateRow;
    for (const row of plateRows) {
      const { subject, variant, label } = plateSubject(row);
      if (unsorted.has(normalizeMaterialKey(subject))) continue;
      const painted =
        row.source.kind === 'count' ? row.source.count.painted : row.source.amount.painted;
      const linked = painted && namedTarget(protocol, painted, subject);
      const linkedInstance = linked?.instance && {
        material: linked.material,
        instance: linked.instance,
      };
      const found = painted ? linkedInstance : findInstance(matches, subject);
      const material = linked?.material ?? findMaterial(listed, subject) ?? found?.material;
      const owner = material
        ? rowForMaterial(material)
        : findNamed(mixRows, subject, candidate => candidate.name);
      const isOnSeveralPlates = (platesBySubject.get(normalizeMaterialKey(subject))?.size ?? 0) > 1;
      const tags = [
        found ? found.instance.name.trim() : '',
        isOnSeveralPlates ? labwareTitle(plateMap) : '',
        variant,
      ].filter(Boolean);
      let target: ValueTableRow | undefined;
      if (material !== undefined || owner !== undefined) {
        target = owner && tags.length ? subRowOf(owner, tags.join(TAG_SEPARATOR)) : owner;
        if (found && target && !target.swatch) target.swatch = swatchOf(subject);
      } else {
        const plateTag = platesRow && !isOnSeveralPlates ? [labwareTitle(plateMap)] : [];
        target = subject
          ? subRowOf(plateRow, [subject, ...plateTag, ...tags].join(TAG_SEPARATOR))
          : countRow;
        if (subject && !target.swatch) target.swatch = swatchOf(subject);
      }
      target?.cells.push({
        id: row.id,
        nameId: row.id,
        columnKey: columnKey(label),
        label,
        fullName:
          row.source.kind === 'count' ? plateCountName(row.name, plateMap, plates) : row.name,
        ...plateCellFields(row),
        neededFor: NOT_NEEDED,
        origin: 'plate',
        linkedTo: { kind: 'saved', source: { kind: 'plate', row } },
      });
      const held = row.source.kind === 'amount' ? row.source.amount : undefined;
      if (held?.wells) {
        target?.cells.push(
          countCell(
            {
              kind: 'count',
              id: board.names.get(nameKey(held.wells.name))?.id ?? `${row.id}:wells`,
              name: held.wells.name,
              count: held.source.keys.length,
            },
            held.wells.label
          )
        );
      }
    }
  }

  const runs = dilutionRuns(protocol);
  const runTagsByKey = runTags(protocol.series, runs);
  const ownersByFirstRun = new Map(
    [...firstRuns(protocol, runs)].map(([owner, run]) => [run, owner])
  );
  const inheritedVolumeIds = new Set<string>();
  for (const run of runs) {
    const tag = runTagsByKey.get(run.key);
    if (tag === undefined) continue;
    const material = findMaterial(listed, run.subject);
    const owner =
      (material && rowForMaterial(material)) ??
      findNamed(mixRows, run.subject, candidate => candidate.name) ??
      draftRow(`series:${run.key}`, run.subject, PLATE_GROUP_KEY, {
        valueRow: undefined,
        material: undefined,
        status: 'current',
      });
    const target = tag ? subRowOf(owner, `series${tag}`) : owner;
    const sharedVolume = material && sharedPrepSource(board.kinds, [material.id], 'volumePerWell');
    if (material && sharedVolume?.isAssaySetup && !inheritedVolumeIds.has(material.id)) {
      inheritedVolumeIds.add(material.id);
      const inherited = dilutionVolumeCell(
        material,
        sharedVolume.entry,
        assaySetupTitleOf(protocol)
      );
      if (!owner.cells.some(cell => cell.columnKey === inherited.columnKey)) {
        owner.cells.push(inherited);
      }
    }
    const seriesOwner = ownersByFirstRun.get(run);
    for (const number of seriesNumbers(run, tag, board.kinds)) {
      const cell = seriesCell(number, run, assaySetupTitleOf(protocol));
      const own =
        seriesOwner === undefined
          ? undefined
          : ownSeriesValue(board.kinds, seriesOwner, run.series, number.field);
      const ownCell = own && owner.cells.find(candidate => candidate.nameId === own.id);
      const isOwnBlank = !own?.value.trim();
      if (!own || !isSameNumber(number.field, own, number)) {
        if (ownCell && isOwnBlank) owner.cells.splice(owner.cells.indexOf(ownCell), 1);
        target.cells.push(cell);
      } else if (ownCell && !isOwnBlank) {
        ownCell.canRemove = false;
        ownCell.note = cell.note;
      }
    }
  }

  for (const entry of board.names.values()) {
    if (entry.kind !== 'count') continue;
    for (const noun of SAMPLE_NOUNS) {
      const suffix = `:${lowerLead(countLabel(noun))}`;
      const material = entry.id.endsWith(suffix)
        ? materials.get(entry.id.slice(0, -suffix.length))
        : undefined;
      const row = material && rowForMaterial(material);
      row?.cells.push(countCell(entry, countLabel(noun)));
    }
  }

  for (const subject of subjects) {
    const owner = subject.instance && rowForMaterial(subject.material);
    if (!owner || !subject.instance) continue;
    const instanceName = subject.instance.name.trim();
    for (const noun of sampleNounsOf(board.kinds, [subjectOwner(subject)])) {
      const wells = findTermOn(board.kinds, WELLS, [subjectOwner(subject)], noun);
      if (wells?.kind !== 'count' || !wells.id.startsWith(cellPartId(subject, 'wells'))) {
        continue;
      }
      const row = subRowOf(owner, instanceName);
      const column = columnKey(countLabel(noun));
      if (!row.cells.some(cell => cell.columnKey === column))
        row.cells.push(countCell(wells, countLabel(noun)));
    }
  }

  for (const material of listed) {
    if (material.recipe.length) rowForMaterial(material);
  }
  for (const row of [...rows]) {
    const { material } = row;
    if (!material?.recipe.length) continue;
    const placements = recipePlacements(material, board.kinds);
    const stockAmount = material.values[STOCK_FIELD] ?? '';
    if (material.units[STOCK_FIELD] === FOLD_UNIT && stockAmount.trim()) {
      row.cells.push(
        ...placements.map(placement =>
          workedCell(
            `${row.id}:final${placement.idEnd}`,
            `${finalConcentrationName(row.name)}${placement.nameEnd}`,
            board.results.get(`${mixFinalId(material.id)}${placement.idEnd}`),
            placement
          )
        )
      );
    }
    for (const entry of material.recipe) {
      const ingredient = materials.get(entry.materialId);
      const ingredientName = ingredient?.name.trim() ?? upperLead(REMOVED_FROM_MATERIALS);
      const subRow = subRowOf(row, ingredientName, ingredient && displayNameOf(ingredient));
      subRow.cells.push(
        {
          id: `${row.id}:recipe:${entry.id}`,
          nameId: recipeAmountId(material.id, entry.id),
          columnKey: columnKey(MIX_CONCENTRATION.word),
          label: MIX_CONCENTRATION.word,
          fullName: mixConcentrationName(row.name, ingredientName),
          value: entry.amount,
          unit: entry.unit,
          units: undefined,
          isEditable: true,
          canRemove: false,
          note: '',
          neededFor: NOT_NEEDED,
          origin: 'materials',
          linkedTo: {
            kind: 'saved',
            source: { kind: 'recipe', materialId: material.id, entryId: entry.id },
          },
        },
        ...placements.map(placement =>
          workedCell(
            `${row.id}:recipe:${entry.id}:final${placement.idEnd}`,
            `${finalConcentrationName(`${row.name} ${ingredientName}`)}${placement.nameEnd}`,
            board.results.get(`${recipeFinalId(material.id, entry.id)}${placement.idEnd}`),
            placement
          )
        )
      );
    }
  }

  const isIgnored = (cell: ValueCell) => board.takenNameIds.has(cell.nameId);
  for (const row of rows) {
    const ignored = [row, ...row.subRows.values()].flatMap(({ cells }) => cells.filter(isIgnored));
    if (!row.material || !ignored.length) continue;
    const isCounted = countedIds.has(row.material.id);
    const used = usedInsteadFromMaterials(row.material, ignored, board, isCounted);
    const usedIds = new Set(used.map(cell => cell.nameId));
    row.cells = [...row.cells.filter(cell => !usedIds.has(cell.nameId)), ...used];
  }

  for (const need of needs) {
    if (need.kind !== 'absent' || need.routed.destination.kind === 'general') continue;
    const { destination, fullName } = need.routed;
    const material = destination.materialId ? materials.get(destination.materialId) : undefined;
    const row =
      (destination.kind === 'row' && destination.valueRowId
        ? tableRowsById.get(destination.valueRowId)
        : undefined) ??
      (material && rowForMaterial(material));
    if (!row) continue;
    const field = destination.kind === 'field' ? destination.field : undefined;
    const label =
      destination.kind === 'row'
        ? destination.label
        : material
          ? fieldLabel(material, destination.field)
          : '';
    const key = columnKey(label);
    if (!key || row.cells.some(cell => cell.columnKey === key)) continue;
    const place = field && material ? fieldPlace(material, field) : undefined;
    row.cells.push({
      id: `need:${row.id}:${key}`,
      nameId: `need:${row.id}:${key}`,
      columnKey: key,
      label,
      fullName,
      value: '',
      unit: place?.unit ?? '',
      units: place?.units,
      isEditable: true,
      canRemove: false,
      note: '',
      neededFor: need.neededFor,
      origin: field ? 'materials' : 'typed',
      linkedTo: { kind: 'need', routed: need.routed },
    });
  }

  const blankNeeds = new Map(
    needs.flatMap(need => (need.kind === 'blank' ? [[need.id, need.neededFor] as const] : []))
  );
  for (const cell of rows.flatMap(row => [
    ...row.cells,
    ...[...row.subRows.values()].flatMap(subRow => subRow.cells),
  ])) {
    const neededFor = blankNeeds.get(cell.nameId);
    if (neededFor && cell.isEditable && !cell.value.trim()) cell.neededFor = neededFor;
  }
  for (const row of rows.flatMap(row => [row, ...row.subRows.values()])) {
    const isCountedPerContainer = row.cells.some(
      cell => containerOf(cell.label)?.isCount && cell.columnKey !== SAMPLES_COLUMN
    );
    if (isCountedPerContainer) {
      row.cells = row.cells.filter(cell => cell.columnKey !== SAMPLES_COLUMN);
    }
    row.cells = withOneCellPerColumn(withoutBlanksAlreadyFilled(row.cells), isIgnored);
  }

  const groupKeys = [...new Set(rows.map(row => row.groupKey))].sort(
    (a, b) => groupOrder(a) - groupOrder(b)
  );
  return groupKeys.map(key => {
    const groupRows = rows
      .filter(row => row.groupKey === key)
      .flatMap(({ groupKey: _groupKey, subRows, ...row }): ValueTableRow[] => {
        const attached = withAmountsUnderTheirName([...subRows.values()]);
        if (!attached.length) return [row];
        const color = row.swatch?.color;
        return [
          { ...row, rail: { place: 'start', color } },
          ...attached.map(
            (subRow, index): ValueTableRow => ({
              ...subRow,
              rail: { place: index === attached.length - 1 ? 'end' : 'middle', color },
            })
          ),
        ];
      });
    const columns = orderColumns(groupRows);
    return {
      key,
      label: groupLabel(key),
      columns,
      rows: groupRows.map(row => ({
        ...row,
        addableColumns: addableColumnsOf(row, columns, board),
      })),
    };
  });
}

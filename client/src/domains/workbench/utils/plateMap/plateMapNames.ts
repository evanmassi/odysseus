import {
  colorLinesOf,
  lineValueOf,
  normalizeMaterialKey,
  unitScale,
  type LineValue,
  type MaterialItem,
  type PlateLine,
  type PlateMap,
  type ProtocolSeries,
  isWellFilled,
} from '@odysseus/shared-schemas';

import {
  dimensionKey,
  displayValue,
  formatCount,
  MOI_NOTATION,
  PAIR_NOTATION,
  quantityOf,
  readNumber,
} from '../formulas/quantities';
import { materialsById } from '../materials/materialLookup';
import {
  CELLS_PER_WELL,
  FINAL_CONCENTRATION,
  MASS_PER_WELL,
  MOI,
  perLabwareKind,
  type SampleNoun,
  TOP_CONCENTRATION,
  TOP_DILUTION,
  VOLUME_PER_WELL,
  WELLS,
  WELLS_USED,
  type Term,
} from '../terms/termList';
import { isConcentrationUnit, seriesTopTerm } from '../terms/termLookup';
import { lowerLead, upperLead } from '../values/valueNames';

import { cachedPerObject } from './cachedPerObject';
import {
  LABWARE_KIND_PLURALS,
  labwareOf,
  labwareTypeAt,
  wordsForTypes,
  type LabwareType,
} from './labwareCatalog';
import { smallestFirst } from './plainAmounts';
import { labwareTitle } from './plateMapTabs';
import { seriesUnit } from './plateSeries';
import { colorLinesAt } from './wellContents';

import type { SolvedBoard } from '../formulas/boardCalculation';

export interface PlateMapCount {
  name: string;
  label: string;
  subject: string;
  count: number;
  key: string;
  kind: 'value' | 'used' | 'total';
  term?: { key: string; noun: SampleNoun };
  painted?: LineValue;
}

interface PlateAmountSource {
  kind: 'wells';
  lineId: string;
  keys: string[];
}

export interface PlateAmount {
  key: string;
  name: string;
  label: string;
  subject: string;
  variant: string;
  wells?: { name: string; label: string };
  value: string;
  unit: string;
  source: PlateAmountSource;
  term?: { key: string; noun?: SampleNoun };
  painted?: LineValue;
}

const PER_LABWARE_KIND_TERMS = new Map([
  [dimensionKey({ volume: 1 }), VOLUME_PER_WELL],
  [dimensionKey({ count: 1 }), CELLS_PER_WELL],
  [dimensionKey({ mass: 1 }), MASS_PER_WELL],
]);

const LEGEND_WORDS = new Map<Term, string>([
  [TOP_CONCENTRATION, 'conc.'],
  [TOP_DILUTION, 'dil.'],
]);

export const seriesLegendWord = (series: ProtocolSeries, board: SolvedBoard): string =>
  ('top' in series ? LEGEND_WORDS.get(seriesTopTerm(seriesUnit(series, board))) : undefined) ??
  'amount';

const keysHolding = (card: PlateMap, line: PlateLine, value: LineValue) =>
  Object.keys(card.samples).filter(key => card.samples[key][line.id]?.valueId === value.id);

export const lineValueCounts = (card: PlateMap): ReadonlyMap<string, number> =>
  new Map(
    card.lines.flatMap(line =>
      line.values.map(value => [value.id, keysHolding(card, line, value).length] as const)
    )
  );

const allLabwareTypes = (card: PlateMap): LabwareType[] => [
  ...card.plates.map(candidate => candidate.labware),
  ...card.otherLabware.map(set => set.labware),
];

function valueCounts(card: PlateMap): PlateMapCount[] {
  const colorLines = colorLinesOf(card);
  const lines = [...colorLines, ...card.lines.filter(line => !colorLines.includes(line))];
  const byText = new Map<string, { value: LineValue; keys: Set<string> }>();
  for (const line of lines) {
    for (const value of line.values) {
      const keys = keysHolding(card, line, value);
      const textKey = normalizeMaterialKey(value.text.trim());
      if (!keys.length || !value.text.trim()) continue;
      const counted = byText.get(textKey) ?? { value, keys: new Set<string>() };
      byText.set(textKey, counted);
      for (const key of keys) counted.keys.add(key);
    }
  }
  return [...byText.values()].map(({ value, keys }) => {
    const text = value.text.trim();
    const { noun, plural } = wordsForTypes([...keys].map(key => labwareTypeAt(card, key)));
    return {
      name: `${text} ${plural}`,
      label: upperLead(plural),
      subject: text,
      count: keys.size,
      key: value.id,
      kind: 'value' as const,
      term: { key: WELLS.key, noun },
      painted: value,
    };
  });
}

function countLabware(card: PlateMap): PlateMapCount[] {
  const usedKeys = Object.keys(card.samples).filter(key => isWellFilled(card, key));
  const nouns = [...new Set(allLabwareTypes(card).map(type => labwareOf(type).kind))];
  const used = (nouns.length > 1 ? nouns : [undefined]).map((noun): PlateMapCount => {
    const keys = noun
      ? usedKeys.filter(key => labwareOf(labwareTypeAt(card, key)).kind === noun)
      : usedKeys;
    const name = `${upperLead(noun ? LABWARE_KIND_PLURALS[noun] : wordsForTypes(allLabwareTypes(card)).plural)} used`;
    const key = noun ? `used:${noun}` : 'used';
    return {
      name,
      label: name,
      subject: '',
      count: keys.length,
      key,
      kind: 'used',
      term: { key: WELLS_USED.key, noun: noun ?? wordsForTypes(allLabwareTypes(card)).noun },
    };
  });
  const plateTotals = [...new Set(card.plates.map(candidate => candidate.labware))].map(
    (type): PlateMapCount => {
      const count = card.plates.filter(candidate => candidate.labware === type).length;
      const name = `${labwareOf(type).label}s`;
      return {
        name,
        label: name,
        subject: '',
        count,
        key: `count:${type}`,
        kind: 'total',
      };
    }
  );
  const setTotals = [...new Set(card.otherLabware.map(set => set.labware))].map(
    (type): PlateMapCount => {
      const labware = labwareOf(type);
      const count = card.otherLabware
        .filter(set => set.labware === type)
        .reduce((sum, set) => sum + set.count, 0);
      const name = `${labware.label.replace(/ (flask|dish|tube)$/, '')} ${LABWARE_KIND_PLURALS[labware.kind]}`;
      return {
        name,
        label: name,
        subject: '',
        count,
        key: `count:${type}`,
        kind: 'total',
      };
    }
  );
  return [...valueCounts(card), ...used, ...plateTotals, ...setTotals];
}

function amountTerm(
  unit: string,
  labwareKind: SampleNoun
): { term: Term; noun?: SampleNoun } | undefined {
  if (unit === PAIR_NOTATION) return undefined;
  if (unit === MOI_NOTATION) return { term: MOI };
  if (isConcentrationUnit(unit)) return { term: FINAL_CONCENTRATION };
  const term = PER_LABWARE_KIND_TERMS.get(dimensionKey(unitScale(unit)?.dimension ?? {}));
  return term && { term, noun: labwareKind };
}

function amountNoun(unit: string, found: ReturnType<typeof amountTerm>): string {
  if (unit === PAIR_NOTATION) return 'ratio';
  if (!found) return 'amount';
  return lowerLead((found.noun ? perLabwareKind(found.term, found.noun) : found.term).word);
}

interface PlainCell {
  key: string;
  amount: string;
  unit: string;
  shownAmount: string;
}

const isSameAmount = (cells: PlainCell[]) =>
  new Set(cells.map(cell => cell.shownAmount)).size === 1;

function shownAmountOf(amount: string, unit: string, found: ReturnType<typeof amountTerm>): string {
  const cells = found?.term === CELLS_PER_WELL ? readNumber(amount) : undefined;
  return cells === undefined ? displayValue(amount, unit) : formatCount(cells);
}

function byAmount(cells: readonly PlainCell[]): PlainCell[][] {
  const groups = new Map<string, PlainCell[]>();
  for (const cell of cells) {
    groups.set(cell.shownAmount, [...(groups.get(cell.shownAmount) ?? []), cell]);
  }
  return [...groups.values()]
    .map(group => ({ group, quantity: quantityOf(group[0].amount, group[0].unit) }))
    .sort(smallestFirst)
    .map(({ group }) => group);
}

function amountsOnPlate(card: PlateMap): PlateAmount[] {
  const amounts: PlateAmount[] = [];
  const colorLines = colorLinesOf(card);
  const colorValueAt = (key: string) => {
    const [line] = colorLinesAt(card, key, colorLines);
    return line && lineValueOf(line, card.samples[key]?.[line.id]);
  };

  for (const line of card.lines) {
    const plain = new Map<
      string,
      {
        subject: string;
        noun: string;
        term: ReturnType<typeof amountTerm>;
        painted: LineValue;
        cells: PlainCell[];
      }
    >();
    for (const [key, lines] of Object.entries(card.samples)) {
      const entry = lines[line.id];
      const painted = lineValueOf(line, entry);
      const subject = painted?.text.trim() ?? '';
      if (!entry || !painted || !subject) continue;
      if (entry.seriesId === undefined && (entry.amount ?? '').trim()) {
        const unit = entry.unit ?? '';
        const term = amountTerm(unit, labwareOf(labwareTypeAt(card, key)).kind);
        const noun = amountNoun(unit, term);
        const groupKey = `${normalizeMaterialKey(noun)}:${painted.id}`;
        const amountGroup = plain.get(groupKey) ?? { subject, noun, term, painted, cells: [] };
        plain.set(groupKey, amountGroup);
        const amount = (entry.amount ?? '').trim();
        amountGroup.cells.push({
          key,
          amount,
          unit,
          shownAmount: shownAmountOf(amount, unit, term),
        });
      }
    }

    for (const [groupKey, { subject, noun, term, painted, cells }] of plain) {
      const base = `a:${line.id}:${groupKey}`;
      const fromWells = (inWells: PlainCell[]) => ({
        subject,
        label: upperLead(noun),
        value: inWells[0].amount,
        unit: inWells[0].unit,
        source: { kind: 'wells' as const, lineId: line.id, keys: inWells.map(cell => cell.key) },
      });
      if (isSameAmount(cells)) {
        amounts.push({
          key: base,
          name: `${subject} ${noun}`,
          variant: '',
          ...fromWells(cells),
          ...(term && { term: { key: term.term.key, noun: term.noun } }),
          painted,
        });
        continue;
      }
      const named = new Set<PlainCell>();
      for (const value of colorLines.flatMap(colorLine => colorLine.values)) {
        const inValue = cells.filter(cell => colorValueAt(cell.key) === value);
        if (inValue.length && isSameAmount(inValue)) {
          inValue.forEach(cell => named.add(cell));
          amounts.push({
            key: `${base}:${value.id}`,
            name: `${subject} ${noun} in ${value.text.trim()}`,
            variant: `in ${value.text.trim()}`,
            ...fromWells(inValue),
          });
        }
      }
      for (const same of byAmount(cells.filter(cell => !named.has(cell)))) {
        const variant = `at ${same[0].shownAmount}`;
        const { plural } = wordsForTypes(same.map(cell => labwareTypeAt(card, cell.key)));
        amounts.push({
          key: `${base}:${variant}`,
          name: `${subject} ${noun} ${variant}`,
          variant,
          wells: { name: `${subject} ${plural} ${variant}`, label: upperLead(plural) },
          ...fromWells(same),
        });
      }
    }
  }
  return amounts;
}

export const plateMapCounts: (card: PlateMap) => readonly PlateMapCount[] =
  cachedPerObject(countLabware);

export const PLATE_TOTAL_LEAD = 'plates:';

export const isOneOfSeveralPlates = (plateMaps: readonly PlateMap[]): boolean =>
  plateMaps.length > 1;

export const plateCountName = (
  name: string,
  card: PlateMap,
  plateMaps: readonly PlateMap[]
): string => (isOneOfSeveralPlates(plateMaps) ? `${name} on ${labwareTitle(card)}` : name);

export const plateAmounts: (card: PlateMap) => readonly PlateAmount[] =
  cachedPerObject(amountsOnPlate);

export function materialWellCounts(
  cards: readonly PlateMap[],
  materials: readonly MaterialItem[]
): Map<MaterialItem, number> {
  return new Map(
    [...materialSampleCounts(cards, materials)].map(([material, byNoun]) => [
      material,
      [...byNoun.values()].reduce((sum, count) => sum + count, 0),
    ])
  );
}

export function materialSampleCounts(
  cards: readonly PlateMap[],
  materials: readonly MaterialItem[]
): Map<MaterialItem, Map<SampleNoun, number>> {
  const counts = new Map<MaterialItem, Map<SampleNoun, number>>();
  const byId = materialsById(materials);
  for (const card of cards) {
    for (const [key, lines] of Object.entries(card.samples)) {
      const noun = labwareOf(labwareTypeAt(card, key)).kind;
      const linked = card.lines.flatMap(line =>
        (lineValueOf(line, lines[line.id])?.links ?? []).flatMap(link => {
          const material = byId.get(link.materialId);
          return material ? [material] : [];
        })
      );
      for (const material of new Set(linked)) {
        const byNoun = counts.get(material) ?? new Map<SampleNoun, number>();
        byNoun.set(noun, (byNoun.get(noun) ?? 0) + 1);
        counts.set(material, byNoun);
      }
    }
  }
  return counts;
}

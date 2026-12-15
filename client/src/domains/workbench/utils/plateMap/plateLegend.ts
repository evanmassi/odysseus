import {
  isFilledEntry,
  lineValueOf,
  normalizeMaterialKey,
  usedWellKeys,
  type LineValue,
  type PlateLine,
  type PlateMap,
  type Protocol,
  type ProtocolControl,
} from '@odysseus/shared-schemas';

import { labwareTypeAt, wordsForTypes, type LabwareWords } from './labwareCatalog';
import { plainAmountProgress, plainAmountsOf } from './plainAmounts';
import { controlAt } from './plateControls';
import {
  indicatorKindOf,
  shownColorOf,
  solidTint,
  type IndicatorKind,
  type LineLayer,
} from './plateLayers';
import { tabNameOf, tabOfWell } from './plateMapTabs';
import { seriesFactorText } from './plateSeries';
import { amountProgress, dilutionRanges, wellLine } from './wellContents';

import type { SolvedBoard } from '../formulas/boardCalculation';

export interface LegendName {
  key: string;
  value: LineValue | undefined;
  text: string;
  kind: IndicatorKind;
  color: string | undefined;
}

export interface LegendAmount {
  text: string;
  wellCount: number;
  shade: number;
}

export interface LegendBlock {
  key: string;
  names: LegendName[];
  details: string[];
  amounts: LegendAmount[];
  wellCount?: number;
}

export interface LegendControl {
  control: ProtocolControl;
  wellCount: number;
  added: string[];
  lacking: string[];
}

export interface ControlLookalike {
  key: string;
  control: ProtocolControl;
  wellKeys: string[];
  words: LabwareWords;
  tabId: string;
  tabName: string;
}

interface PlateLegend {
  rows: LegendBlock[][];
  controls: LegendControl[];
  lookalikes: ControlLookalike[];
  fadesByAmount: boolean;
}

interface Dose {
  amounts: string;
  factor: string;
}

interface NameOnPlate extends LegendName {
  line: PlateLine;
  wellKeys: ReadonlySet<string>;
  treatedKeys: ReadonlySet<string>;
  wellsKey: string;
  doses: Dose[];
  levels: LegendAmount[];
}

type Block = NameOnPlate[];

interface PlateWells {
  used: string[];
  byControl: Map<string, string[]>;
  controlOf: (key: string) => ProtocolControl | undefined;
}

const NO_AMOUNT = 'no amount';

function addTo<Item>(lists: Map<string, Item[]>, key: string, item: Item) {
  const list = lists.get(key) ?? [];
  list.push(item);
  lists.set(key, list);
}

const doseText = (dose: Dose, isEach: boolean) =>
  `${dose.amounts}${isEach ? ' each' : ''}${dose.factor ? `, ${dose.factor} dilution` : ''}`;

const isSameDose = (a: readonly Dose[], b: readonly Dose[]) =>
  a.length === b.length &&
  a.every((dose, index) => doseText(dose, false) === doseText(b[index], false));

function dilutionDoses(
  card: PlateMap,
  seriesById: Protocol['series'],
  line: PlateLine,
  keys: Iterable<string>,
  board: SolvedBoard
): Dose[] {
  const doses = dilutionRanges(card, seriesById, line, keys, board).flatMap(
    ({ seriesId, amounts }) => {
      const series = seriesById[seriesId];
      if (!series) return [];
      return [{ amounts, factor: 'top' in series ? seriesFactorText(series, board) : '' }];
    }
  );
  return [...new Map(doses.map(dose => [doseText(dose, false), dose])).values()];
}

function amountLevels(
  card: PlateMap,
  line: PlateLine,
  value: LineValue | undefined,
  wellKeys: ReadonlySet<string>
): LegendAmount[] {
  const plain = plainAmountsOf(card, line.id, value?.id);
  const withAmount = new Set(plain.flatMap(({ keys }) => keys));
  const bare = [...wellKeys].filter(
    key => !withAmount.has(key) && card.samples[key][line.id].seriesId === undefined
  );
  const hasSeveral = plain.length > 1 || (plain.length === 1 && bare.length > 0);
  if (!hasSeveral) return [];
  const levels = [...plain].reverse().map(({ text, keys }) => ({
    text,
    wellCount: keys.length,
    shade: solidTint(plainAmountProgress(card, keys[0], line)),
  }));
  return bare.length
    ? [...levels, { text: NO_AMOUNT, wellCount: bare.length, shade: solidTint(undefined) }]
    : levels;
}

function nameOnPlate(
  card: PlateMap,
  seriesById: Protocol['series'],
  line: PlateLine,
  kind: IndicatorKind,
  value: LineValue | undefined,
  wellKeys: ReadonlySet<string>,
  wells: PlateWells,
  board: SolvedBoard
): NameOnPlate {
  const levels = amountLevels(card, line, value, wellKeys);
  const plain = plainAmountsOf(card, line.id, value?.id);
  const single: Dose[] =
    plain.length === 1 && !levels.length ? [{ amounts: plain[0].text, factor: '' }] : [];
  const doses = [...dilutionDoses(card, seriesById, line, wellKeys, board), ...single];
  const name = value?.text.trim() ?? '';
  const isDoseTheName = !name && doses.length === 1;
  return {
    key: `${line.id}:${value?.id ?? ''}`,
    value,
    text: isDoseTheName ? doseText(doses[0], false) : name,
    kind,
    color: value && shownColorOf(card, value, kind),
    line,
    wellKeys,
    treatedKeys: new Set([...wellKeys].filter(key => !wells.controlOf(key))),
    wellsKey: [...wellKeys].sort().join(','),
    doses: isDoseTheName ? [] : doses,
    levels,
  };
}

function namesOnPlate(
  card: PlateMap,
  seriesById: Protocol['series'],
  layers: readonly LineLayer[],
  wells: PlateWells,
  board: SolvedBoard
): NameOnPlate[] {
  return layers.flatMap(({ line, role }) => {
    const kind = indicatorKindOf(role);
    if (!kind) return [];
    const keysByValue = new Map<string, Set<string>>();
    for (const key of wells.used) {
      const entry = card.samples[key]?.[line.id];
      if (!isFilledEntry(entry)) continue;
      const valueId = lineValueOf(line, entry)?.id ?? '';
      const keys = keysByValue.get(valueId) ?? new Set<string>();
      keys.add(key);
      keysByValue.set(valueId, keys);
    }
    const placeOf = (valueId: string) => {
      const place = line.values.findIndex(value => value.id === valueId);
      return place === -1 ? line.values.length : place;
    };
    return [...keysByValue]
      .sort(([a], [b]) => placeOf(a) - placeOf(b))
      .map(([valueId, keys]) => {
        const value = line.values.find(candidate => candidate.id === valueId);
        return nameOnPlate(card, seriesById, line, kind, value, keys, wells, board);
      });
  });
}

const isNamed = (name: NameOnPlate) => !!name.value?.text.trim();

function blocksOf(names: readonly NameOnPlate[]): Block[] {
  const blocks: Block[] = [];
  const canJoin = (name: NameOnPlate) => isNamed(name) && !name.levels.length;
  for (const name of names) {
    const together =
      canJoin(name) &&
      blocks.find(block => canJoin(block[0]) && block[0].wellsKey === name.wellsKey);
    if (together) together.push(name);
    else blocks.push([name]);
  }
  return blocks;
}

const sharesTreatedWell = (a: Block, b: Block) =>
  [...a[0].treatedKeys].some(key => b[0].treatedKeys.has(key));

const blockKeyOf = (block: Block) => block.map(name => name.key).join('+');

function rowsFromWells(blocks: readonly Block[]): Block[][] {
  const treated = new Set(blocks.flatMap(block => [...block[0].treatedKeys]));
  const isEverywhere = (block: Block) => block[0].treatedKeys.size === treated.size;
  const isWithin = (inner: Block, outer: Block) =>
    [...inner[0].treatedKeys].every(key => outer[0].treatedKeys.has(key));
  const partnersOf = new Map(
    blocks.map(block => [
      block,
      new Set(
        blocks.filter(
          other =>
            other !== block &&
            !isEverywhere(other) &&
            !isWithin(other, block) &&
            sharesTreatedWell(block, other)
        )
      ),
    ])
  );
  const haveSameCompany = (a: Block, b: Block) => {
    const [ofA, ofB] = [
      partnersOf.get(a) ?? new Set<Block>(),
      partnersOf.get(b) ?? new Set<Block>(),
    ];
    return (!ofA.size && !ofB.size) || [...ofA].some(partner => ofB.has(partner));
  };
  const isOnLineOf = (a: Block, b: Block) =>
    a.some(name => b.some(other => other.line.id === name.line.id));
  const groups: Block[][] = [];
  for (const block of blocks) {
    const home = groups.find(
      group =>
        group.every(other => !sharesTreatedWell(other, block)) &&
        group.some(other => isOnLineOf(other, block) || haveSameCompany(other, block))
    );
    if (home) home.push(block);
    else groups.push([block]);
  }
  const loose = groups.filter(group => group.length === 1).map(([block]) => block);
  const grouped = groups.filter(group => group.length > 1);
  return loose.length ? [loose, ...grouped] : grouped;
}

function detailsOf([first, ...others]: Block): string[] {
  if (others.every(name => isSameDose(name.doses, first.doses)))
    return first.doses.map(dose => doseText(dose, others.length > 0));
  return [first, ...others].flatMap(name =>
    name.doses.map(dose => `${name.text}: ${doseText(dose, false)}`)
  );
}

const legendNameOf = ({ key, value, text, kind, color }: NameOnPlate): LegendName => ({
  key,
  value,
  text,
  kind,
  color,
});

function legendBlockOf(block: Block, usedCount: number): LegendBlock {
  const [first] = block;
  const isSaidElsewhere = first.levels.length > 0 || first.wellKeys.size === usedCount;
  return {
    key: blockKeyOf(block),
    names: block.map(legendNameOf),
    details: detailsOf(block),
    amounts: first.levels,
    wellCount: isSaidElsewhere ? undefined : first.wellKeys.size,
  };
}

function controlsOf(
  controls: readonly ProtocolControl[],
  names: readonly NameOnPlate[],
  shownNames: readonly NameOnPlate[],
  wells: PlateWells
): LegendControl[] {
  return controls.flatMap(control => {
    const keys = wells.byControl.get(control.id);
    if (!keys) return [];
    const isHeld = (name: NameOnPlate) => keys.some(key => name.wellKeys.has(key));
    const ownName = normalizeMaterialKey(control.name);
    const added = names
      .filter(
        name =>
          name.text &&
          !name.treatedKeys.size &&
          isHeld(name) &&
          normalizeMaterialKey(name.text) !== ownName
      )
      .map(name => [name.text, ...name.doses.map(dose => doseText(dose, false))].join(' '));
    const lacking = shownNames.filter(name => name.text && !isHeld(name)).map(name => name.text);
    return [{ control, wellCount: keys.length, added, lacking }];
  });
}

function lookalikesOf(
  card: PlateMap,
  seriesById: Protocol['series'],
  controls: readonly ProtocolControl[],
  wells: PlateWells,
  board: SolvedBoard
): ControlLookalike[] {
  const contentsAt = (key: string) =>
    card.lines
      .flatMap(line => {
        const entry = card.samples[key]?.[line.id];
        if (!isFilledEntry(entry)) return [];
        const readable = wellLine(card, seriesById, key, line, board)?.readable ?? '';
        return [`${line.id}:${entry.valueId ?? ''}:${readable}`];
      })
      .join('|');
  const controlByContents = new Map<string, ProtocolControl>();
  for (const control of controls) {
    for (const key of wells.byControl.get(control.id) ?? []) {
      const contents = contentsAt(key);
      if (!controlByContents.has(contents)) controlByContents.set(contents, control);
    }
  }
  const found = new Map<string, Omit<ControlLookalike, 'words'>>();
  for (const key of wells.used) {
    if (wells.controlOf(key)) continue;
    const control = controlByContents.get(contentsAt(key));
    const tab = tabOfWell(card, key);
    if (!control || !tab) continue;
    const foundKey = `${control.id}|${tab.id}`;
    const lookalike = found.get(foundKey) ?? {
      key: foundKey,
      control,
      wellKeys: [],
      tabId: tab.id,
      tabName: tabNameOf(card, tab),
    };
    lookalike.wellKeys.push(key);
    found.set(foundKey, lookalike);
  }
  const controlOrder = (lookalike: Omit<ControlLookalike, 'words'>) =>
    controls.indexOf(lookalike.control);
  return [...found.values()]
    .sort((a, b) => controlOrder(a) - controlOrder(b))
    .map(lookalike => {
      const involved = [
        ...lookalike.wellKeys,
        ...(wells.byControl.get(lookalike.control.id) ?? []),
      ];
      return { ...lookalike, words: wordsForTypes(involved.map(key => labwareTypeAt(card, key))) };
    });
}

function plateWells(card: PlateMap, controls: readonly ProtocolControl[]): PlateWells {
  const used = usedWellKeys(card);
  const controlOf = (key: string) => controlAt(controls, card, key);
  const byControl = new Map<string, string[]>();
  for (const key of used) {
    const control = controlOf(key);
    if (control) addTo(byControl, control.id, key);
  }
  return { used, byControl, controlOf };
}

export function plateLegend(
  card: PlateMap,
  seriesById: Protocol['series'],
  layers: readonly LineLayer[],
  controls: readonly ProtocolControl[],
  board: SolvedBoard
): PlateLegend {
  const wells = plateWells(card, controls);
  const names = namesOnPlate(card, seriesById, layers, wells, board);
  const rows = rowsFromWells(blocksOf(names.filter(name => name.treatedKeys.size)));
  const shownNames = rows.flat(2);
  return {
    rows: rows.map(row => row.map(block => legendBlockOf(block, wells.used.length))),
    controls: controlsOf(controls, names, shownNames, wells),
    lookalikes: lookalikesOf(card, seriesById, controls, wells, board),
    fadesByAmount: shownNames.some(name =>
      [...name.wellKeys].some(key => amountProgress(card, seriesById, key, name.line) !== undefined)
    ),
  };
}

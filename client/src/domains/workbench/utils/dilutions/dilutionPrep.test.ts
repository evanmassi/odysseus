import { produce } from 'immer';

import { calculateBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { linkReferences } from '../formulas/referenceLinks';
import { SHORT_NAME_FIELD } from '../materials/materialCatalog';
import { linkPlateNames } from '../materials/renameFollowing';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';
import {
  removeSeries,
  removeSeriesEverywhere,
  setPrepSetting,
  startSeries,
} from '../plateMap/seriesEdits';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { diluentUses, runDiluents } from './dilutionDiluents';
import { recordOnMaterial, setDilutionDefault, setSharedPrepValue } from './dilutionEdits';
import { dilutionGroups } from './dilutionGroups';
import { dilutionDefaults, dilutionPrep, type DilutionDefaultKey } from './dilutionPrep';
import { dilutionRuns, type DilutionRun } from './dilutionRuns';
import { stockFor } from './dilutionStock';
import { runCounts } from './seriesNumbers';

import type { MaterialItem, ProtocolSeries, Protocol } from '@odysseus/shared-schemas';

const material = (name: string, values: Record<string, string>, units: Record<string, string>) =>
  ({
    id: name,
    group: 'chem',
    type: 'Drug or inhibitor',
    name,
    shownFields: Object.keys(values),
    values,
    units,
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  }) as MaterialItem;

type ValueLine = { name: string; value: string; unit: string };

const SHARED_PREP: ValueLine[] = [
  { name: 'Total well vol.', value: '80', unit: 'µL' },
  { name: 'Drug X vol./well', value: '20', unit: 'µL' },
  { name: 'Drug X extra (dead vol.)', value: '20', unit: '%' },
];

function protocolWith(
  series: ProtocolSeries,
  materials: MaterialItem[],
  values: ValueLine[] = SHARED_PREP
): Protocol {
  const cells = Object.fromEntries(
    ['A', 'B', 'C'].flatMap(row =>
      [0, 1, 2, 3].map(step => [
        `p:${row}${step + 1}`,
        { drug: { valueId: 'x', seriesId: 's', seriesPoint: step } },
      ])
    )
  );
  const protocol = {
    pages: [{ id: 'page', name: 'Setup', steps: [] }],
    materials: { items: materials, customGroups: [] },
    values: { items: values.map((line, index) => ({ id: `v${index}`, ...line })), rows: [] },
    calculations: { items: [] },
    series: { s: structuredClone(series) },
    plateMaps: [
      plateMapWith({
        title: 'Assay plate',
        plates: [{ id: 'p', labware: '96', name: '' }],
        lines: [{ id: 'drug', name: '', role: 'auto', values: [{ id: 'x', text: 'Drug X' }] }],
        samples: cells,
      }),
    ],
    flowCytometryPanels: [],
    notes: [],
    cards: [
      {
        id: 'materials',
        type: 'materials',
        page: 'page',
        x: 0,
        y: 0,
        w: 12,
        h: 4,
        foldedGroups: [],
      },
      { id: 'map-card', type: 'plateMap', page: 'page', shows: 'map', side: 'assay' },
      {
        id: 'values',
        type: 'values',
        page: 'page',
        x: 0,
        y: 4,
        w: 6,
        h: 6,
      },
    ],
    diluent: '',
  } as unknown as Protocol;
  linkPlateNames(protocol);
  keepRecognizedTerms(protocol);
  return protocol;
}

const doseSeries = {
  top: '300',
  unit: 'nM',
  dilutionFactor: '3',
};
const withDiluent = (diluent: string): ProtocolSeries => ({ ...doseSeries, prep: { diluent } });
const valuesOf = (protocol: Protocol) => protocol.values.items;
const drugStock = material(
  'Drug X',
  { 'stock-concentration': '10' },
  { 'stock-concentration': 'µM' }
);
const defaultOf = (protocol: Protocol, key: DilutionDefaultKey) => {
  const found = dilutionDefaults(protocol, calculateBoard(collectBoardNames(protocol))).find(
    setting => setting.key === key
  );
  if (!found) throw new Error(`no ${key}`);
  return found;
};
const prepFor = (protocol: Protocol) => {
  const board = calculateBoard(collectBoardNames(protocol));
  return dilutionPrep(dilutionGroups(protocol, board)[0], protocol, board, 'RPMI');
};
const resultOf = (protocol: Protocol, name: string) => {
  const board = calculateBoard(collectBoardNames(protocol));
  const entry = board.names.get(name);
  const result = entry && board.results.get(entry.id);
  return result?.status === 'ok' ? result.output.text : result;
};
const antibody = (values: Record<string, string>, units: Record<string, string>) => ({
  ...material('Drug X', values, units),
  group: 'ab',
  type: 'Antibody',
});
const rpmi = { ...material('RPMI', {}, {}), group: 'media', type: 'Medium' };

describe('dilution prep', () => {
  it('pools the plates that point at one series into one prep sized for all their wells', () => {
    const protocol = protocolWith(doseSeries, []);
    const [plateMap] = protocol.plateMaps;
    const copy = structuredClone(plateMap);
    copy.id = 'copy';
    copy.title = 'Assay plate copy';
    protocol.plateMaps.push(copy);
    const runs = dilutionRuns(protocol);
    expect(runs).toHaveLength(1);
    expect(runs[0].members.map(member => member.plateId)).toEqual(['map', 'copy']);
    expect(runs[0].places).toEqual(['Assay plate · Plate 1', 'Assay plate copy · Plate 1']);
    expect(runs[0].replicatesByPoint.get(0)).toBe(6);
    expect(dilutionRuns(protocol)[0].replicatesByPoint.get(0)).toBe(6);
    const alone = { ...protocol, plateMaps: [plateMap] };
    expect(dilutionRuns(alone)[0].places).toEqual(['Plate 1']);
  });

  it('keeps a separate series its own prep, even with the same numbers', () => {
    const protocol = protocolWith(doseSeries, []);
    const copy = structuredClone(protocol.plateMaps[0]);
    copy.id = 'copy';
    protocol.series['other'] = { ...doseSeries };
    for (const lines of Object.values(copy.samples)) lines['drug'].seriesId = 'other';
    protocol.plateMaps.push(copy);
    expect(dilutionRuns(protocol).map(run => run.key)).toEqual(['s', 'other']);
  });

  it('finds each dilution series on the plates with its most replicated point', () => {
    const [run] = dilutionRuns(protocolWith(doseSeries, []));
    expect(run).toMatchObject({ members: [{ plateId: 'map', seriesId: 's' }], subject: 'Drug X' });
    expect([...run.replicatesByPoint.values()]).toEqual([3, 3, 3, 3]);
  });

  it('rounds volumes to the pipettes without naming them and makes the top point from stock', () => {
    const result = prepFor(protocolWith(doseSeries, [drugStock]));
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.summary).toBe('300 nM · 1:3 · 4 points');
    expect(result.strength).toBe('4×');
    expect(result.transferText).toBe('40 µL');
    expect(result.drugs[0].stockText).toBe('14.4 µL');
    expect(
      result.points.map(({ volume, drugs: [{ final, workingConc }] }) => [
        volume,
        final,
        workingConc,
      ])
    ).toEqual([
      ['120 µL', '300 nM', '1.2 µM'],
      ['80 µL', '100 nM', '400 nM'],
      ['80 µL', '33.3 nM', '133 nM'],
      ['80 µL', '11.1 nM', '44.4 nM'],
    ]);
    expect(result.points.map(({ level }) => level.toFixed(3))).toEqual([
      '0.667',
      '0.667',
      '0.667',
      '1.000',
    ]);
    expect(result.notes).toEqual([
      ['Top', '120 µL (14.4 µL stock + 105.6 µL RPMI)'],
      ['Then 2–4', '80 µL RPMI each'],
      ['RPMI total', '346 µL'],
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("names the diluent in the recipe by its material's short name, typed either way", () => {
    const medium = material(
      'ImmunoCult™-XF T Cell Expansion Medium',
      { 'short-name': 'ImmunoCult XF' },
      {}
    );
    const protocol = protocolWith(doseSeries, [drugStock, medium]);
    const notesFor = (chosen: string) => {
      const board = calculateBoard(collectBoardNames(protocol));
      const result = dilutionPrep(dilutionGroups(protocol, board)[0], protocol, board, chosen);
      return result.kind === 'ready' ? result.notes : [];
    };
    const expected = [
      ['Top', '120 µL (14.4 µL stock + 105.6 µL ImmunoCult XF)'],
      ['Then 2–4', '80 µL ImmunoCult XF each'],
      ['ImmunoCult XF total', '346 µL'],
    ];
    expect(notesFor(medium.name)).toEqual(expected);
    expect(notesFor('immunocult xf')).toEqual(expected);
    medium.shownFields = [];
    expect(notesFor(medium.name)[1]).toEqual(['Then 2–4', `80 µL ${medium.name} each`]);
  });

  it('preps a top typed with a thousands comma exactly as one typed without', () => {
    const prepOf = (top: string) => prepFor(protocolWith({ ...doseSeries, top }, [drugStock]));
    const withComma = prepOf('1,000');
    if (withComma.kind !== 'ready') throw new Error(withComma.problem);
    expect(withComma.summary).toBe('1 µM · 1:3 · 4 points');
    expect(withComma).toEqual(prepOf('1000'));
  });

  it('reads an untyped dilution factor as missing, like an untyped top', () => {
    const summaryOf = (change: Partial<typeof doseSeries>) =>
      prepFor(protocolWith({ ...doseSeries, ...change }, [drugStock])).summary;
    expect(summaryOf({ dilutionFactor: '' })).toBe('300 nM · 1:? · 4 points');
    expect(summaryOf({ top: '', dilutionFactor: '' })).toBe('? · 1:? · 4 points');
    expect(summaryOf({ dilutionFactor: '0' })).toBe('300 nM · 1:0 · 4 points');
  });

  it('shows a tiny stock volume as it is, without telling the scientist what to pipette with', () => {
    const strong = material(
      'Drug X',
      { 'stock-concentration': '10' },
      { 'stock-concentration': 'mM' }
    );
    const result = prepFor(protocolWith(doseSeries, [strong]));
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.drugs[0].stockText).toBe('0.0144 µL');
    expect(result.warnings).toEqual([]);
  });

  it('asks for the shared volumes before working anything out', () => {
    expect(prepFor(protocolWith(doseSeries, [drugStock], []))).toMatchObject({
      kind: 'problem',
      problem: 'Set the vol./well here, or as "Drug X vol./well" in Values.',
    });
    expect(prepFor(protocolWith(doseSeries, [drugStock], SHARED_PREP.slice(1)))).toMatchObject({
      kind: 'problem',
      problem: 'Set the total well vol. here, or as "Total well vol." in Values.',
    });
  });

  it("reads the total well vol. from Assay setup only, never a drug's own", () => {
    const shared = prepFor(protocolWith(doseSeries, [drugStock]));
    const own = prepFor(
      protocolWith(
        doseSeries,
        [drugStock],
        [...SHARED_PREP, { name: 'Drug X total well vol.', value: '160', unit: 'µL' }]
      )
    );
    if (shared.kind !== 'ready' || own.kind !== 'ready') throw new Error('not ready');
    expect(defaultOf(protocolWith(doseSeries, [drugStock]), 'totalWellVolume')).toMatchObject({
      value: '80',
    });
    expect(shared.shared.volumePerWell).toMatchObject({
      value: '20',
      unit: 'µL',
      inherited: '',
      edit: { kind: 'source', source: { kind: 'item', itemId: 'v1' } },
    });
    expect(shared.strength).toBe('4×');
    expect(own.strength).toBe('4×');
  });

  it('edits a vol./well typed on the plate where it is saved', () => {
    const protocol = produce(
      protocolWith({ ...doseSeries }, [drugStock], [SHARED_PREP[0], SHARED_PREP[2]]),
      draft => {
        const [plateMap] = draft.plateMaps;
        plateMap.lines.push({
          id: 'vol',
          name: '',
          role: 'auto',
          values: [{ id: 'w', text: 'Drug X' }],
        });
        for (const lines of Object.values(plateMap.samples)) {
          lines['vol'] = { valueId: 'w', amount: '20', unit: 'µL' };
        }
      }
    );
    const { volumePerWell } = prepFor(protocol).shared;
    expect(volumePerWell).toMatchObject({
      value: '20',
      edit: { kind: 'source', source: { kind: 'plate' } },
    });
    const [run] = dilutionRuns(protocol);
    const written = produce(protocol, draft =>
      setSharedPrepValue(draft, run, volumePerWell, '25', 'page')
    );
    expect(written.plateMaps[0].samples['p:A1']['vol']).toMatchObject({ amount: '25', unit: 'µL' });
    expect(prepFor(written).shared.volumePerWell).toMatchObject({ value: '25' });
  });

  it('makes exactly enough when no extra is set anywhere', () => {
    const protocol = protocolWith(doseSeries, [drugStock], SHARED_PREP.slice(0, 2));
    const board = calculateBoard(collectBoardNames(protocol));
    expect(board.names.get('drug x vol. needed')).toMatchObject({
      formula: 'Drug X replicates × Drug X vol./well',
    });
    expect(prepFor(protocol).shared.extra).toMatchObject({ value: '', edit: { kind: 'new' } });
  });

  it('marks the missing vol./well as needed in Values', () => {
    const board = calculateBoard(collectBoardNames(protocolWith(doseSeries, [drugStock], [])));
    const strength = board.names.get('drug x working strength');
    const result = strength && board.results.get(strength.id);
    expect(result).toMatchObject({ status: 'error', missingName: 'Drug X vol./well' });
  });

  it('runs a 1:N series forward from undiluted stock', () => {
    const ratio: ProtocolSeries = {
      top: '100',
      unit: '1:N',
      dilutionFactor: '2',
    };
    const result = prepFor(protocolWith(ratio, []));
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.points.map(({ drugs: [{ final }] }) => final)).toEqual([
      '1:100',
      '1:200',
      '1:400',
      '1:800',
    ]);
    expect(result.points[0].drugs[0].workingConc).toBe('1:25');
    expect(result.drugs[0].stockShown).toBe('undiluted');
  });

  it('runs forward from a 1:N top named in Values', () => {
    const result = prepFor(
      protocolWith(
        { top: 'First dilution', unit: '', dilutionFactor: '2' },
        [],
        [...SHARED_PREP, { name: 'First dilution', value: '100', unit: '1:N' }]
      )
    );
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.points.map(({ drugs: [{ final }] }) => final)).toEqual([
      '1:100',
      '1:200',
      '1:400',
      '1:800',
    ]);
  });
});

describe('a series in a unit the app does not rescale', () => {
  it('rounds its concentrations like every other number', () => {
    const units = { top: '300', dilutionFactor: '3' };
    const activity = material(
      'Drug X',
      { 'stock-concentration': '1000' },
      { 'stock-concentration': 'U/mL' }
    );
    const result = prepFor(protocolWith({ ...units, unit: 'U/mL' }, [activity]));
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.points[2].drugs[0].final).toBe('33.3 U/mL');
  });

  it('makes the series from a stock in the same unit', () => {
    const activity = material(
      'Drug X',
      { 'stock-concentration': '10000' },
      { 'stock-concentration': 'U/mL' }
    );
    const result = prepFor(
      protocolWith({ top: '300', unit: 'U/mL', dilutionFactor: '3' }, [activity])
    );
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.drugs[0].stock).toMatchObject({ kind: 'ready' });
    expect(result.drugs[0].stockText).toBe('14.4 µL');
  });

  it('says the top conc. needs a unit when it has none', () => {
    const result = prepFor(
      protocolWith({ top: '300', unit: '', dilutionFactor: '3' }, [drugStock])
    );
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.drugs[0].stock).toEqual({
      kind: 'problem',
      issue: 'The top conc. has no unit. Add one so it can be made from the 10 µM stock.',
    });
    expect(result.points[2].drugs[0].final).toBe('33.3');
  });
});

describe('diluents', () => {
  const medium = { ...material('RPMI', {}, {}), group: 'media', type: 'Medium' };

  it('totals the diluent a series needs and shows it on the material', () => {
    const protocol = protocolWith(withDiluent('RPMI'), [drugStock, medium]);
    const board = calculateBoard(collectBoardNames(protocol));
    const need = board.names.get('total rpmi needed');
    expect(need).toMatchObject({ kind: 'calculation', formula: 'Drug X diluent total' });
    const result = need && board.results.get(need.id);
    expect(result?.status === 'ok' && result.output).toEqual({
      text: '346 µL',
      unrounded: '345.6 µL',
    });
    expect(diluentUses(protocol, board)).toEqual([{ materialId: 'RPMI', need: '346 µL' }]);
  });

  it('names the diluent total by its short name', () => {
    const fullName = 'ImmunoCult-XF T Cell Expansion Medium';
    const shortened = {
      ...material(fullName, { [SHORT_NAME_FIELD]: 'Immunocult XF' }, {}),
      group: 'media',
      type: 'Medium',
    };
    const protocol = protocolWith(withDiluent(fullName), [drugStock, shortened]);
    const board = calculateBoard(collectBoardNames(protocol));
    expect(board.names.get('total immunocult xf needed')).toMatchObject({ kind: 'calculation' });
  });

  it("totals the protocol's diluent for a series that has none of its own", () => {
    const protocol = { ...protocolWith(doseSeries, [drugStock, medium]), diluent: 'RPMI' };
    const board = calculateBoard(collectBoardNames(protocol));
    expect(diluentUses(protocol, board)).toEqual([{ materialId: 'RPMI', need: '346 µL' }]);
  });

  it("gives a series its own diluent, or the protocol's when it has none or it was cleared", () => {
    const runs = (diluents: Array<string | undefined>) =>
      diluents.map((diluent, index) => ({
        key: String(index),
        series: diluent === undefined ? doseSeries : withDiluent(diluent),
      })) as unknown as DilutionRun[];
    const chosen = runs([undefined, 'PBS', '', ' ']);
    expect([...runDiluents(chosen, 'RPMI').values()]).toEqual(['RPMI', 'PBS', 'RPMI', 'RPMI']);
    expect([...runDiluents(chosen, '').values()]).toEqual(['', 'PBS', '', '']);
  });
});

describe('dilution prep as calculations', () => {
  it('writes each prep line as a read-only calculation with its working', () => {
    const protocol = protocolWith(doseSeries, [drugStock]);
    const board = calculateBoard(collectBoardNames(protocol));
    const stock = board.names.get('drug x stock to take');
    expect(stock).toMatchObject({
      kind: 'calculation',
      formula: 'Drug X top vol. × Drug X top working conc. ÷ Drug X stock conc.',
      workedOut: { key: 's', subject: 'Drug X' },
    });
    const result = stock && board.results.get(stock.id);
    expect(result?.status === 'ok' && result.output).toEqual({
      text: '14.4 µL',
      unrounded: '14.4 µL',
    });
  });

  it('crosses mass and molar through the molecular weight', () => {
    const weighed = material(
      'Drug X',
      { 'stock-concentration': '10', 'molecular-weight': '150' },
      { 'stock-concentration': 'mg/mL', 'molecular-weight': 'kDa' }
    );
    weighed.group = 'ab';
    weighed.type = 'Antibody';
    const result = prepFor(protocolWith(doseSeries, [weighed]));
    expect(result.kind === 'ready' && result.drugs[0].stockText).toBe('2.16 µL');
  });

  it("names the series' own numbers for the drug, not the plate, counting from the plate", () => {
    const board = calculateBoard(collectBoardNames(protocolWith(doseSeries, [drugStock])));
    expect(board.names.get('drug x top conc.')).toMatchObject({ value: '300', unit: 'nM' });
    expect(board.names.get('drug x dil. factor')).toMatchObject({ value: '3' });
    expect(board.names.get('drug x points')).toMatchObject({ kind: 'count', count: 4 });
    expect(board.names.get('drug x replicates')).toMatchObject({ kind: 'count', count: 3 });
    expect(board.names.get('drug x diluent total')).toMatchObject({
      formula: 'Drug X diluent in top + Drug X diluent per point × (Drug X points − 1)',
    });
  });

  it('lets a typed Points or Replicates win over what the plate counts', () => {
    const answer = (protocol: Protocol, name: string) => {
      const board = calculateBoard(collectBoardNames(protocol));
      const entry = board.names.get(name);
      const result = entry && board.results.get(entry.id);
      return result?.status === 'ok' ? result.output.text : '';
    };
    const counted = protocolWith(doseSeries, [drugStock]);
    const typed = protocolWith({ ...doseSeries, points: '6', replicates: '6' }, [drugStock]);
    const board = calculateBoard(collectBoardNames(typed));
    expect(board.names.get('drug x points')).toMatchObject({ kind: 'value', value: '6' });
    expect(board.names.get('drug x replicates')).toMatchObject({ kind: 'value', value: '6' });
    expect(answer(counted, 'drug x vol. needed')).toBe('72 µL');
    expect(answer(typed, 'drug x vol. needed')).toBe('144 µL');
    const typedPrep = prepFor(typed);
    expect(typedPrep.kind === 'ready' && typedPrep.summary).toBe('300 nM · 1:3 · 6 points');
  });

  it('stops a prep whose name is already taken, instead of reading the wrong number', () => {
    const protocol = protocolWith(
      doseSeries,
      [drugStock],
      [...SHARED_PREP, { name: 'Drug X round to', value: '50', unit: 'µL' }]
    );
    expect(prepFor(protocol)).toMatchObject({
      kind: 'problem',
      problem: 'Rename "Drug X round to": the Drug X dilution prep needs that name.',
    });
  });

  it('keeps its own number when a Values entry takes the name of one of its series numbers', () => {
    const protocol = protocolWith(
      doseSeries,
      [drugStock],
      [...SHARED_PREP.slice(0, 2), { name: 'Drug X dil. factor', value: '10', unit: '' }]
    );
    const prep = prepFor(protocol);
    expect(prep.kind === 'ready' && prep.summary).toBe('300 nM · 1:3 · 4 points');
    expect(resultOf(protocol, 'drug x transfer')).toBe('30 µL');
  });
});

describe('stock lookup', () => {
  it('asks for a stock, then for a molecular weight in the unit that suits the material', () => {
    expect(stockFor(undefined, 'Drug X', 'nM', false)).toMatchObject({
      kind: 'ask',
      need: 'stock',
      issue: 'Drug X is not in Materials yet.',
    });
    const massStock = material(
      'Nivolumab',
      { 'stock-concentration': '10' },
      { 'stock-concentration': 'mg/mL' }
    );
    expect(stockFor(massStock, 'Nivolumab', 'nM', false)).toMatchObject({
      kind: 'ask',
      need: 'weight',
      unit: 'kDa',
    });
  });

  it('crosses mass and molar through the molecular weight', () => {
    const weighed = antibody(
      { 'stock-concentration': '10', 'molecular-weight': '150' },
      { 'stock-concentration': 'mg/mL', 'molecular-weight': 'kDa' }
    );
    const prep = prepFor(protocolWith(doseSeries, [weighed]));
    expect(prep.kind === 'ready' && prep.drugs[0].stockText).toBe('2.16 µL');
  });

  it('reads a stock or weight saved without a unit in the unit Materials shows for it', () => {
    const typedOnly = material('Drug X', { 'stock-concentration': '10' }, {});
    expect(stockFor(typedOnly, 'Drug X', 'nM', false)).toMatchObject({
      kind: 'ready',
      shown: '10 mM',
    });
    const prep = prepFor(protocolWith(doseSeries, [typedOnly]));
    expect(prep.kind === 'ready' && prep.drugs[0].stockText).toBe('0.0144 µL');
    const weighed = antibody(
      { 'stock-concentration': '10', 'molecular-weight': '150' },
      { 'stock-concentration': 'mg/mL' }
    );
    const weighedPrep = prepFor(protocolWith(doseSeries, [weighed]));
    expect(weighedPrep.kind === 'ready' && weighedPrep.drugs[0].stockText).toBe('2.16 µL');
  });

  it('asks again for a molecular weight saved in a unit that is not a weight per mole', () => {
    const misfiled = antibody(
      { 'stock-concentration': '10', 'molecular-weight': '150' },
      { 'stock-concentration': 'mg/mL', 'molecular-weight': 'mg/mL' }
    );
    expect(stockFor(misfiled, 'Drug X', 'nM', false)).toMatchObject({
      kind: 'ask',
      need: 'weight',
      unit: 'kDa',
    });
    const prep = prepFor(protocolWith(doseSeries, [misfiled]));
    expect(prep.kind === 'ready' && [prep.drugs[0].stock.kind, prep.drugs[0].stockText]).toEqual([
      'ask',
      undefined,
    ]);
  });

  it('makes the top named in Values from the stock by its own unit, not one left on the dilution', () => {
    const weighed = antibody(
      { 'stock-concentration': '10', 'molecular-weight': '150' },
      { 'stock-concentration': 'mg/mL', 'molecular-weight': 'kDa' }
    );
    const linkedTop = protocolWith(
      { top: 'Highest dose', unit: 'nM', dilutionFactor: '3' },
      [weighed],
      [...SHARED_PREP, { name: 'Highest dose', value: '0.045', unit: 'mg/mL' }]
    );
    expect(resultOf(linkedTop, 'drug x stock to take')).toBe('2.16 µL');
    const prep = prepFor(linkedTop);
    expect(prep.kind === 'ready' && prep.drugs[0].stockText).toBe('2.16 µL');
  });
});

describe('dilution edits', () => {
  it('saves Round to onto the series and answers onto a new material', () => {
    const protocol = protocolWith(doseSeries, []);
    setPrepSetting(protocol, 's', 'roundTo', '10');
    recordOnMaterial(
      protocol,
      'Drug X',
      'stock-concentration',
      '5',
      'mM',
      name => material(name, {}, {}),
      protocol.pages[0].id
    );
    expect(protocol.series['s'].prep).toEqual({ roundTo: '10' });
    expect(protocol.materials.items[0]).toMatchObject({
      name: 'Drug X',
      values: { 'stock-concentration': '5' },
      units: { 'stock-concentration': 'mM' },
    });
  });

  it('brings back the material set aside instead of adding another, keeping the stock it has', () => {
    const withStock = (values: Record<string, string>, units: Record<string, string>) => {
      const protocol = protocolWith(doseSeries, [
        { ...material('Drug X', values, units), isSetAside: true },
      ]);
      recordOnMaterial(
        protocol,
        'Drug X',
        'stock-concentration',
        '5',
        'mM',
        name => ({ ...material(name, { 'stock-concentration': '1' }, {}), id: 'new' }),
        protocol.pages[0].id
      );
      return protocol.materials.items;
    };
    expect(withStock({}, {})).toMatchObject([
      {
        id: 'Drug X',
        isSetAside: false,
        values: { 'stock-concentration': '5' },
        units: { 'stock-concentration': 'mM' },
      },
    ]);
    expect(
      withStock({ 'stock-concentration': '10' }, { 'stock-concentration': 'µM' })
    ).toMatchObject([
      {
        id: 'Drug X',
        isSetAside: false,
        values: { 'stock-concentration': '10' },
        units: { 'stock-concentration': 'µM' },
      },
    ]);
  });

  it('edits the shared number in Values, or adds it where the math looks', () => {
    const protocol = protocolWith(doseSeries, [drugStock], SHARED_PREP.slice(0, 1));
    const before = prepFor(protocol);
    const [run] = dilutionRuns(protocol);
    setDilutionDefault(protocol, defaultOf(protocol, 'totalWellVolume'), '100', 'page');
    setSharedPrepValue(protocol, run, before.shared.volumePerWell, '25', 'page');
    setSharedPrepValue(protocol, run, before.shared.extra, '', 'page');
    const { values } = protocol;
    expect(values.rows).toEqual([{ id: expect.any(String), materialId: 'Drug X' }]);
    expect(values.items).toEqual([
      {
        id: 'v0',
        name: 'Total well vol.',
        value: '100',
        unit: 'µL',
        term: { key: 'total-well-volume', noun: 'well' },
      },
      {
        id: expect.any(String),
        name: 'Vol./well',
        value: '25',
        unit: 'µL',
        row: values.rows[0].id,
      },
    ]);
    keepRecognizedTerms(protocol);
    const after = prepFor(protocol);
    expect(after.kind === 'ready' && after.strength).toBe('4×');
  });

  it('adds the total well vol. under Assay setup, making a Values card if there is none', () => {
    const protocol = protocolWith(doseSeries, [drugStock], []);
    protocol.cards = protocol.cards.filter(card => card.type !== 'values');
    setDilutionDefault(protocol, defaultOf(protocol, 'totalWellVolume'), '80', 'page');
    expect(valuesOf(protocol)).toEqual([
      { id: expect.any(String), name: 'Total well vol.', value: '80', unit: 'µL' },
    ]);
  });
});

describe('settings every dilution shares', () => {
  const everyDilution: ValueLine[] = [
    { name: 'Total well vol.', value: '80', unit: 'µL' },
    { name: 'Dilution vol./well', value: '20', unit: 'µL' },
    { name: 'Extra (dead vol.)', value: '10', unit: '%' },
    { name: 'Round to', value: '10', unit: 'µL' },
  ];

  it('gives each series the shared numbers, shown in grey until it sets its own', () => {
    const result = prepFor(protocolWith(doseSeries, [drugStock], everyDilution));
    if (result.kind !== 'ready') throw new Error(result.problem);
    expect(result.strength).toBe('4×');
    expect(result.shared.volumePerWell).toMatchObject({
      value: '',
      inherited: '20',
      edit: { kind: 'new', name: 'Drug X vol./well' },
    });
    expect(result.shared.extra).toMatchObject({ value: '', inherited: '10' });
    expect(result.roundTo).toEqual({ own: '', inherited: '10' });
  });

  it('shows a shared number in the unit beside the box, whatever unit it is kept in', () => {
    const inMilliliters = everyDilution.map(line =>
      line.name === 'Dilution vol./well' ? { ...line, value: '0.02', unit: 'mL' } : line
    );
    const typed = protocolWith(doseSeries, [drugStock], inMilliliters);
    expect(prepFor(typed).shared.volumePerWell.inherited).toBe('20');
    const calculated = (formula: string) =>
      produce(typed, draft => {
        draft.values.items = draft.values.items.filter(
          item => !('name' in item) || item.name !== 'Dilution vol./well'
        );
        draft.calculations.items = [
          { id: 'dose', name: 'Dilution vol./well', formula, unit: 'mL' },
        ];
        keepRecognizedTerms(draft);
      });
    expect(prepFor(calculated('10 µL × 2')).shared.volumePerWell.inherited).toBe('20');
    expect(prepFor(calculated('10 ng × 2')).shared.volumePerWell.inherited).toBe('?');
  });

  it('shows the shared Round to in µL when it is calculated or kept in another unit', () => {
    const roundTo = (value: string, unit: string) =>
      everyDilution.map(entry => (entry.name === 'Round to' ? { ...entry, value, unit } : entry));
    const typed = protocolWith(doseSeries, [drugStock], roundTo('0.002', 'mL'));
    expect(prepFor(typed).roundTo.inherited).toBe('2');
    const calculated = produce(typed, draft => {
      draft.values.items = draft.values.items.filter(
        item => !('name' in item) || item.name !== 'Round to'
      );
      draft.calculations.items = [
        { id: 'round', name: 'Round to', formula: '1 µL × 2', unit: 'µL' },
      ];
      keepRecognizedTerms(draft);
    });
    expect(prepFor(calculated).roundTo.inherited).toBe('2');
  });

  it("sets one series' own number without changing the shared one", () => {
    const protocol = protocolWith(doseSeries, [drugStock], everyDilution);
    const before = prepFor(protocol);
    setSharedPrepValue(protocol, dilutionRuns(protocol)[0], before.shared.extra, '25', 'page');
    keepRecognizedTerms(protocol);
    expect(defaultOf(protocol, 'extra')).toMatchObject({ value: '10' });
    expect(prepFor(protocol).shared.extra).toMatchObject({ value: '25', inherited: '' });
  });

  it('rounds to the shared Round to until the series sets its own', () => {
    const protocol = protocolWith(doseSeries, [drugStock], everyDilution);
    const board = calculateBoard(collectBoardNames(protocol));
    const transfer = [...board.names.values()].find(entry => entry.name === 'Drug X transfer');
    expect(transfer).toMatchObject({ formula: expect.stringContaining(', Round to)') });
    setPrepSetting(protocol, 's', 'roundTo', '2');
    expect(prepFor(protocol).roundTo).toEqual({ own: '2', inherited: '' });
  });

  it('keeps the card-wide numbers in Assay setup', () => {
    const protocol = protocolWith(doseSeries, [drugStock], []);
    setDilutionDefault(protocol, defaultOf(protocol, 'volumePerWell'), '20', 'page');
    setDilutionDefault(protocol, defaultOf(protocol, 'roundTo'), '10', 'page');
    expect(valuesOf(protocol)).toEqual([
      { id: expect.any(String), name: 'Dilution vol./well', value: '20', unit: 'µL' },
      { id: expect.any(String), name: 'Round to', value: '10', unit: 'µL' },
    ]);
  });
});

describe('a dilution with no plate', () => {
  const unpainted = (from: Protocol) => {
    const protocol = produce(from, draft => {
      draft.plateMaps[0].samples = {};
    });
    return protocol;
  };

  it('starts on the card for a material and asks for its counts until they are typed', () => {
    let seriesId = '';
    const started = produce(unpainted(protocolWith(doseSeries, [drugStock])), draft => {
      draft.series = {};
      seriesId = startSeries(draft, 'Drug X');
      Object.assign(draft.series[seriesId], { top: '300', unit: 'nM', dilutionFactor: '3' });
    });
    const [run] = dilutionRuns(started);
    expect(run).toMatchObject({ key: seriesId, subject: 'Drug X', members: [], places: [] });
    expect(prepFor(started)).toMatchObject({
      kind: 'problem',
      problem: 'Type how many points and replicates this series has, or paint it on a plate.',
    });
    const counted = produce(started, draft => {
      Object.assign(draft.series[seriesId], { points: '4', replicates: '3' });
    });
    const prep = prepFor(counted);
    expect(prep.kind === 'ready' && prep.summary).toBe('300 nM · 1:3 · 4 points');
    expect(prep.kind === 'ready' && prep.platePoints).toBeUndefined();
  });

  it('stays on the card, named for its drug, when its wells are cleared', () => {
    const painted = produce(protocolWith(doseSeries, [drugStock]), draft => {
      linkReferences(draft, calculateBoard(collectBoardNames(draft)));
    });
    const cleared = produce(painted, draft => removeSeries(draft.plateMaps[0], 's'));
    expect(dilutionRuns(cleared)).toMatchObject([{ key: 's', subject: 'Drug X', members: [] }]);
  });

  it('is removed with every well it was painted on', () => {
    const removed = produce(protocolWith(doseSeries, [drugStock]), draft =>
      removeSeriesEverywhere(draft, ['s'])
    );
    expect(removed.series).toEqual({});
    expect(dilutionRuns(removed)).toEqual([]);
    expect(removed.plateMaps[0].samples).toEqual({});
  });

  it('tells the tube strip how many points the plate paints', () => {
    const prep = prepFor(protocolWith({ ...doseSeries, points: '6' }, [drugStock]));
    expect(prep.kind === 'ready' && [prep.points.length, prep.platePoints]).toEqual([6, 4]);
  });
});

describe('a prep that cannot be made', () => {
  const diluentNeed = (protocol: Protocol) =>
    diluentUses(protocol, calculateBoard(collectBoardNames(protocol)));

  it('stops at a dil. factor of 1 or less, on the card and on the board', () => {
    for (const dilutionFactor of ['0.5', '1']) {
      expect(prepFor(protocolWith({ ...doseSeries, dilutionFactor }, [drugStock]))).toMatchObject({
        kind: 'problem',
        problem: 'The dilution factor has to be greater than 1.',
      });
    }
    const shrinking = protocolWith({ ...withDiluent('RPMI'), dilutionFactor: '0.5' }, [
      drugStock,
      rpmi,
    ]);
    expect(resultOf(shrinking, 'drug x transfer')).toMatchObject({
      status: 'error',
      message: 'The dilution factor has to be greater than 1.',
    });
    expect(resultOf(shrinking, 'drug x stock to take')).toMatchObject({ status: 'error' });
    expect(diluentNeed(shrinking)).toEqual([{ materialId: 'RPMI', need: '' }]);
  });

  it('stops the top diluent and the diluent total when the stock is weaker than the top needs', () => {
    const weak = material(
      'Drug X',
      { 'stock-concentration': '0.5' },
      { 'stock-concentration': 'µM' }
    );
    const protocol = protocolWith(withDiluent('RPMI'), [weak, rpmi]);
    expect(resultOf(protocol, 'drug x diluent in top')).toMatchObject({
      status: 'error',
      message: 'The stock concentration is lower than the top dilution.',
    });
    expect(resultOf(protocol, 'drug x diluent total')).toMatchObject({ status: 'error' });
    expect(diluentNeed(protocol)).toEqual([{ materialId: 'RPMI', need: '' }]);
    const prep = prepFor(protocol);
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.drugs[0].stockText).toBeUndefined();
    expect(prep.warnings).toEqual([
      {
        id: 's:prep:stock',
        text: 'The stock concentration (500 nM Drug X) is lower than the top dilution (1.2 µM).',
      },
    ]);
  });

  it('takes a stock exactly as strong as the top needs as it is, with no diluent in the top', () => {
    const exact = material(
      'Drug X',
      { 'stock-concentration': '1.2' },
      { 'stock-concentration': 'µM' }
    );
    const protocol = protocolWith(withDiluent('RPMI'), [exact, rpmi]);
    const prep = prepFor(protocol);
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.warnings).toEqual([]);
    expect(prep.drugs[0].stockText).toBe('120 µL');
    expect(resultOf(protocol, 'drug x diluent in top')).toBe('0 µL');
    expect(diluentNeed(protocol)).toEqual([{ materialId: 'RPMI', need: '240 µL' }]);
  });

  it('counts the top tube in the diluent total while the stock is not known yet', () => {
    const protocol = protocolWith(withDiluent('RPMI'), [rpmi]);
    expect(resultOf(protocol, 'drug x diluent total')).toBe('360 µL');
    expect(diluentNeed(protocol)).toEqual([{ materialId: 'RPMI', need: '360 µL' }]);
    const prep = prepFor(protocol);
    expect(prep.kind === 'ready' && prep.notes.at(-1)).toEqual(['RPMI total', 'about 360 µL']);
  });
});

describe('typed points and replicates', () => {
  const typed = (counts: Partial<ProtocolSeries>) =>
    produce(protocolWith({ ...doseSeries, ...counts }, [drugStock]), draft => {
      draft.plateMaps[0].samples = {};
    });

  it('takes only whole counts, up to the most wells a plate holds', () => {
    const counted = (points: string) =>
      runCounts(dilutionRuns(typed({ points, replicates: '3' }))[0], calculateBoard([]).kinds)
        .points;
    expect(['4', '384', '2.5', '1e7', '385', '0'].map(counted)).toEqual([
      4,
      384,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(prepFor(typed({ points: '2.5', replicates: '3' }))).toMatchObject({
      kind: 'problem',
      problem: 'Type how many points and replicates this series has, or paint it on a plate.',
    });
  });

  it('warns when typed replicates make less than the plate uses', () => {
    const prep = prepFor(protocolWith({ ...doseSeries, replicates: '2' }, [drugStock]));
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.warnings).toEqual([
      {
        id: 's:prep:needed',
        text: 'Makes enough for 2 replicates, but the plate has 3 per point.',
      },
    ]);
    const more = prepFor(protocolWith({ ...doseSeries, replicates: '4' }, [drugStock]));
    expect(more.kind === 'ready' && more.warnings).toEqual([]);
  });
});

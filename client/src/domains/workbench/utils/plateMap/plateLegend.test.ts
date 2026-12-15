import { colorLinesOf, normalizePlateMap, type PlateMap } from '@odysseus/shared-schemas';

import { calculateBoard } from '../formulas/boardCalculation';

import { plateMapWith } from './fixtures/plateMaps';
import { lineLayers } from './plateLayers';
import { plateLegend, type LegendRow } from './plateLegend';

const board = calculateBoard([]);
const series = {
  sa: { top: '10', unit: 'µM', dilutionFactor: '3' },
  sb: { top: '10', unit: 'µM', dilutionFactor: '3' },
};
const controls = [
  { id: 'nodrug', name: 'No drug', color: '#62b8b0' },
  { id: 'unstim', name: 'Unstimulated', color: '#7f8794' },
];

function drugPlate(): PlateMap {
  const samples: PlateMap['samples'] = {};
  for (const [row, hasCpi] of [
    ['A', true],
    ['B', false],
  ] as const) {
    for (let col = 1; col <= 3; col++) {
      samples[`p:${row}${col}`] = {
        a1: { valueId: 'x1', seriesId: 'sa', seriesPoint: col - 1 },
        a2: { valueId: 'x2', seriesId: 'sb', seriesPoint: col - 1 },
        ...(hasCpi && { cpi: { valueId: 'c' } }),
      };
    }
  }
  samples['p:A5'] = { cpi: { valueId: 'c' } };
  samples['p:B5'] = { cpi: { valueId: 'c' } };
  const card = plateMapWith({
    plates: [{ id: 'p', labware: '96', name: '' }],
    lines: [
      { id: 'cpi', name: 'Stim', role: 'stripe', values: [{ id: 'c', text: 'CPI' }] },
      { id: 'a1', name: '', role: 'auto', values: [{ id: 'x1', text: 'Drug A1' }] },
      { id: 'a2', name: '', role: 'auto', values: [{ id: 'x2', text: 'Drug A2' }] },
    ],
    samples,
    control: { 'p:A5': 'nodrug', 'p:B5': 'nodrug', 'p:A6': 'unstim' },
  });
  normalizePlateMap(card);
  return card;
}

const legendOf = (card: PlateMap) =>
  plateLegend(card, series, lineLayers(card, series, colorLinesOf(card), board), controls, board);

const shown = (row: LegendRow) => ({
  name: row.control?.name ?? row.parts.map(part => part.text).join(' + '),
  has: row.parts.map(part => part.text),
  without: row.missing.map(part => part.text),
  wells: row.wellKeys.length,
});

describe('the plate legend', () => {
  it('has a row for each kind of well, by all it holds, and what each lacks beside the closest fuller row', () => {
    expect(legendOf(drugPlate()).rows.map(shown)).toEqual([
      {
        name: 'CPI + Drug A1 + Drug A2',
        has: ['CPI', 'Drug A1', 'Drug A2'],
        without: [],
        wells: 3,
      },
      { name: 'Drug A1 + Drug A2', has: ['Drug A1', 'Drug A2'], without: ['CPI'], wells: 3 },
    ]);
  });

  it('lists controls by their names, with what is in their wells and what is not', () => {
    expect(legendOf(drugPlate()).controls.map(shown)).toEqual([
      { name: 'No drug', has: ['CPI'], without: ['Drug A1', 'Drug A2'], wells: 2 },
      { name: 'Unstimulated', has: [], without: ['CPI', 'Drug A1', 'Drug A2'], wells: 1 },
    ]);
  });

  it('says a dilution once, for the drugs that step down together in the same wells', () => {
    const [dose, ...others] = legendOf(drugPlate()).doses;
    expect(others).toEqual([]);
    expect(dose.owners.map(owner => owner.text)).toEqual(['Drug A1', 'Drug A2']);
    expect(dose.range).toBe('10 µM → 1.11 µM each, 1:3 dilution');
  });

  it('says a dilution apart for each name it holds, so each joins the drugs it is made with', () => {
    const card = drugPlate();
    card.lines[1].values.push({ id: 'x3', text: 'Drug A' });
    card.samples['p:C1'] = { a1: { valueId: 'x3', seriesId: 'sa', seriesPoint: 0 } };
    card.samples['p:C2'] = { a1: { valueId: 'x3', seriesId: 'sa', seriesPoint: 1 } };
    const doses = legendOf(card).doses.map(dose =>
      dose.owners.map(owner => owner.text).join(' + ')
    );
    expect(doses).toEqual(['Drug A1 + Drug A2', 'Drug A']);
  });

  it('tells one name at several amounts apart, shading each, with the amounts said once', () => {
    const card = plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [{ id: 'cells', name: '', role: 'band', values: [{ id: 'r', text: 'Raji' }] }],
      samples: {
        'p:A1': { cells: { valueId: 'r', amount: '2e4', unit: 'cells' } },
        'p:A2': { cells: { valueId: 'r', amount: '8e4', unit: 'cells' } },
      },
    });
    const legend = legendOf(card);
    expect(legend.rows.map(row => row.parts.map(part => [part.amount, part.shade]))).toEqual([
      [['2.00E+4 cells', 30]],
      [['8.00E+4 cells', 100]],
    ]);
    expect(legend.doses.map(dose => dose.range)).toEqual(['2.00E+4 cells → 8.00E+4 cells']);
  });

  it('says nothing is missing from a row no fuller row holds, like another drug', () => {
    const card = drugPlate();
    card.lines.push({ id: 'b', name: '', role: 'fill', values: [{ id: 'y', text: 'Drug B' }] });
    card.samples['p:C1'] = { cpi: { valueId: 'c' }, b: { valueId: 'y' } };
    const rows = legendOf(card).rows.map(shown);
    expect(rows.find(row => row.name === 'CPI + Drug B')?.without).toEqual([]);
    expect(rows.find(row => row.name === 'Drug A1 + Drug A2')?.without).toEqual(['CPI']);
  });

  it('says nothing is missing when the closest fuller rows differ in what they add', () => {
    const card = drugPlate();
    card.lines.push({ id: 'b', name: '', role: 'fill', values: [{ id: 'y', text: 'Drug B' }] });
    card.samples['p:C1'] = { cpi: { valueId: 'c' }, b: { valueId: 'y' } };
    card.samples['p:C2'] = { cpi: { valueId: 'c' }, a1: { valueId: 'x1' } };
    card.samples['p:C3'] = { cpi: { valueId: 'c' } };
    const rows = legendOf(card).rows.map(shown);
    expect(rows.find(row => row.name === 'CPI')?.without).toEqual([]);
  });

  it('leaves out a lone row of what every well holds, said above the plate already', () => {
    const card = plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [{ id: 'cells', name: '', role: 'auto', values: [{ id: 'p', text: 'PBMC' }] }],
      samples: { 'p:A1': { cells: { valueId: 'p' } }, 'p:A2': { cells: { valueId: 'p' } } },
    });
    expect(legendOf(card).rows).toEqual([]);
  });
});

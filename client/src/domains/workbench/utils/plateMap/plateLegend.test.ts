import { colorLinesOf, normalizePlateMap, type PlateMap } from '@odysseus/shared-schemas';

import { calculateBoard } from '../formulas/boardCalculation';

import { plateMapWith } from './fixtures/plateMaps';
import { lineLayers } from './plateLayers';
import { plateLegend, type LegendBlock, type LegendControl } from './plateLegend';

const board = calculateBoard([]);
const series = {
  sa: { top: '10', unit: 'µM', dilutionFactor: '3' },
  sb: { top: '10', unit: 'µM', dilutionFactor: '3' },
  sc: { top: '30', unit: 'µM', dilutionFactor: '3' },
};
const controls = [
  { id: 'cpionly', name: 'CPI only', color: '#f0b35b' },
  { id: 'nostim', name: 'No stim', color: '#62b8b0' },
  { id: 'vehicle', name: 'Vehicle', color: '#92bf86' },
];
const DENSITIES = ['2e4', '4e4', '8e4'];

const cellsAt = (amount: string) => ({ valueId: 'pbmc', amount, unit: 'cells' });

function densityPlate(): PlateMap {
  const samples: PlateMap['samples'] = {};
  const control: PlateMap['control'] = {};
  DENSITIES.forEach((amount, index) => {
    const row = 'ABC'[index];
    for (let col = 1; col <= 3; col++) {
      samples[`p:${row}${col}`] = {
        cells: cellsAt(amount),
        cpi: { valueId: 'c' },
        a1: { valueId: 'x1', seriesId: 'sa', seriesPoint: col - 1 },
        a2: { valueId: 'x2', seriesId: 'sb', seriesPoint: col - 1 },
      };
      samples[`p:${row}${col + 3}`] = {
        cells: cellsAt(amount),
        cpi: { valueId: 'c' },
        b: { valueId: 'y', seriesId: 'sc', seriesPoint: col - 1 },
      };
    }
    samples[`p:${row}7`] = { cells: cellsAt(amount), cpi: { valueId: 'c' } };
    control[`p:${row}7`] = 'cpionly';
    samples[`p:${row}8`] = { cells: cellsAt(amount), cpi: { valueId: 'none' } };
    control[`p:${row}8`] = 'nostim';
  });
  samples['p:D1'] = { cells: cellsAt('2e4'), cpi: { valueId: 'c' } };
  const card = plateMapWith({
    plates: [{ id: 'p', labware: '96', name: '' }],
    lines: [
      { id: 'cells', name: '', role: 'stripe', values: [{ id: 'pbmc', text: 'PBMC' }] },
      {
        id: 'cpi',
        name: '',
        role: 'band',
        values: [
          { id: 'c', text: 'CPI' },
          { id: 'none', text: 'No stim' },
        ],
      },
      { id: 'a1', name: '', role: 'auto', values: [{ id: 'x1', text: 'Drug A1' }] },
      { id: 'a2', name: '', role: 'auto', values: [{ id: 'x2', text: 'Drug A2' }] },
      { id: 'b', name: '', role: 'auto', values: [{ id: 'y', text: 'Drug B' }] },
    ],
    samples,
    control,
  });
  normalizePlateMap(card);
  return card;
}

const legendOf = (card: PlateMap) =>
  plateLegend(card, series, lineLayers(card, series, colorLinesOf(card), board), controls, board);

const blockShape = (block: LegendBlock) => ({
  name: block.names.map(name => name.text).join(' + '),
  details: block.details,
  amounts: block.amounts.map(({ text, wellCount, shade }) => `${text}: ${wellCount} @${shade}`),
  wells: block.wellCount,
});

const controlShape = ({ control, wellCount, added, lacking }: LegendControl) => ({
  name: control.name,
  wells: wellCount,
  added,
  lacking,
});

const rowNames = (card: PlateMap) =>
  legendOf(card).rows.map(row => row.map(block => blockShape(block).name));

describe('the plate legend', () => {
  it('has a block for each name, names always in the same wells sharing one, and names that never share a well on one row', () => {
    expect(rowNames(densityPlate())).toEqual([
      ['PBMC', 'CPI'],
      ['Drug A1 + Drug A2', 'Drug B'],
    ]);
  });

  it('says each dilution under its name, high to low, once for the names made the same', () => {
    const [, drugs] = legendOf(densityPlate()).rows;
    expect(drugs.map(blockShape)).toEqual([
      {
        name: 'Drug A1 + Drug A2',
        details: ['10 µM → 1.11 µM each, 1:3 dilution'],
        amounts: [],
        wells: 9,
      },
      { name: 'Drug B', details: ['30 µM → 3.33 µM, 1:3 dilution'], amounts: [], wells: 9 },
    ]);
  });

  it('lists a name at several amounts high to low, each with its wells and the shade its wells show, and counts no well Wells used already says', () => {
    const [[cells, cpi]] = legendOf(densityPlate()).rows;
    expect(blockShape(cells)).toEqual({
      name: 'PBMC',
      details: [],
      amounts: ['8.00E+4 cells: 8 @100', '4.00E+4 cells: 8 @65', '2.00E+4 cells: 9 @30'],
      wells: undefined,
    });
    expect(blockShape(cpi).wells).toBe(22);
  });

  it('says what a control lacks against every other well, once however many amounts its wells hold', () => {
    expect(legendOf(densityPlate()).controls.map(controlShape)).toEqual([
      { name: 'CPI only', wells: 3, added: [], lacking: ['Drug A1', 'Drug A2', 'Drug B'] },
      { name: 'No stim', wells: 3, added: [], lacking: ['CPI', 'Drug A1', 'Drug A2', 'Drug B'] },
    ]);
  });

  it('adds to a control only what no other well holds, with its amount', () => {
    const card = densityPlate();
    card.lines.push({ id: 'veh', name: '', role: 'fill', values: [{ id: 'd', text: 'DMSO' }] });
    card.samples['p:E1'] = {
      cells: cellsAt('2e4'),
      cpi: { valueId: 'c' },
      veh: { valueId: 'd', amount: '0.1', unit: '%' },
    };
    card.control['p:E1'] = 'vehicle';
    const vehicle = legendOf(card).controls.find(each => each.control.id === 'vehicle');
    expect(vehicle && controlShape(vehicle)).toEqual({
      name: 'Vehicle',
      wells: 1,
      added: ['DMSO 0.1%'],
      lacking: ['Drug A1', 'Drug A2', 'Drug B'],
    });
  });

  it('finds wells holding just what a control holds that are not marked as it', () => {
    const [lookalike, ...others] = legendOf(densityPlate()).lookalikes;
    expect(others).toEqual([]);
    expect([lookalike.control.name, lookalike.wellKeys, lookalike.words.plural]).toEqual([
      'CPI only',
      ['p:D1'],
      'wells',
    ]);
  });

  it('does not take a well for a control when its amounts differ', () => {
    const card = densityPlate();
    card.samples['p:D1'] = { cells: cellsAt('3e4'), cpi: { valueId: 'c' } };
    expect(legendOf(card).lookalikes).toEqual([]);
  });

  it('keeps names together that only meet in a control', () => {
    const card = densityPlate();
    card.samples['p:E1'] = {
      cells: cellsAt('2e4'),
      a1: { valueId: 'x1', seriesId: 'sa', seriesPoint: 0 },
      a2: { valueId: 'x2', seriesId: 'sb', seriesPoint: 0 },
      b: { valueId: 'y', seriesId: 'sc', seriesPoint: 0 },
    };
    card.control['p:E1'] = 'vehicle';
    expect(rowNames(card)[1]).toEqual(['Drug A1 + Drug A2', 'Drug B']);
  });

  it('puts names that share wells with every row on one row of their own', () => {
    const card = densityPlate();
    card.lines.push({ id: 'il', name: '', role: 'band', values: [{ id: 'i', text: 'IL-2' }] });
    card.samples['p:A1']['il'] = { valueId: 'i' };
    card.samples['p:A4']['il'] = { valueId: 'i' };
    expect(rowNames(card)).toEqual([
      ['PBMC', 'CPI', 'IL-2'],
      ['Drug A1 + Drug A2', 'Drug B'],
    ]);
  });

  it('says each name of a block its own amount when they differ', () => {
    const card = densityPlate();
    for (const [key, lines] of Object.entries(card.samples)) {
      if (lines['a2']) card.samples[key]['a2'] = { valueId: 'x2', amount: '1', unit: 'µM' };
    }
    const [, [drugs]] = legendOf(card).rows;
    expect(drugs.details).toEqual(['Drug A1: 10 µM → 1.11 µM, 1:3 dilution', 'Drug A2: 1 µM']);
  });

  it('lists the amounts of a line with no name, and names it by its one amount', () => {
    const card = plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [
        { id: 'many', name: '', role: 'band', values: [] },
        { id: 'one', name: '', role: 'band', values: [] },
      ],
      samples: {
        'p:A1': { many: { amount: '1', unit: 'µL' }, one: { amount: '5', unit: 'µL' } },
        'p:A2': { many: { amount: '3', unit: 'µL' } },
      },
    });
    expect(legendOf(card).rows.flat().map(blockShape)).toEqual([
      { name: '', details: [], amounts: ['3 µL: 1 @100', '1 µL: 1 @100'], wells: undefined },
      { name: '5 µL', details: [], amounts: [], wells: 1 },
    ]);
  });

  it('puts names on a row by the wells they share, whatever order the lines are in', () => {
    const samples: PlateMap['samples'] = {};
    for (let col = 1; col <= 12; col++) {
      samples[`p:A${col}`] = { cells: { valueId: col <= 6 ? 'raji' : 'jurkat' } };
    }
    for (let col = 1; col <= 6; col++) {
      samples[`p:A${col}`][col <= 3 ? 'asp' : 'ibu'] = { valueId: col <= 3 ? 'a' : 'i' };
    }
    const card = plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [
        { id: 'asp', name: '', role: 'fill', values: [{ id: 'a', text: 'Aspirin' }] },
        { id: 'ibu', name: '', role: 'fill', values: [{ id: 'i', text: 'Ibuprofen' }] },
        {
          id: 'cells',
          name: '',
          role: 'band',
          values: [
            { id: 'raji', text: 'Raji' },
            { id: 'jurkat', text: 'Jurkat' },
          ],
        },
      ],
      samples,
    });
    normalizePlateMap(card);
    expect(rowNames(card)).toEqual([
      ['Aspirin', 'Ibuprofen'],
      ['Raji', 'Jurkat'],
    ]);
  });

  it('says on which plate wells looking like a control are, one line per plate', () => {
    const card = densityPlate();
    card.plates.push({ id: 'q', labware: '96', name: '' });
    card.samples['q:A1'] = { cells: cellsAt('2e4'), cpi: { valueId: 'c' } };
    expect(legendOf(card).lookalikes.map(({ tabName, wellKeys }) => [tabName, wellKeys])).toEqual([
      ['Plate 1', ['p:D1']],
      ['Plate 2', ['q:A1']],
    ]);
  });

  it('counts the wells of a name that have no amount beside those that have one', () => {
    const withBare = (amounts: Array<string | undefined>) => {
      const card = plateMapWith({
        plates: [{ id: 'p', labware: '96', name: '' }],
        lines: [{ id: 'cells', name: '', role: 'band', values: [{ id: 'r', text: 'Raji' }] }],
        samples: Object.fromEntries(
          amounts.map((amount, index) => [
            `p:A${index + 1}`,
            { cells: amount ? { valueId: 'r', amount, unit: 'cells' } : { valueId: 'r' } },
          ])
        ),
      });
      return legendOf(card).rows.flat().map(blockShape)[0].amounts;
    };
    expect(withBare(['2e4', '8e4', undefined])).toEqual([
      '8.00E+4 cells: 1 @100',
      '2.00E+4 cells: 1 @30',
      'no amount: 1 @100',
    ]);
    expect(withBare(['2e4', undefined])).toEqual(['2.00E+4 cells: 1 @100', 'no amount: 1 @100']);
  });

  it('gives a line with no name its own block, named by its dilution', () => {
    const card = densityPlate();
    card.lines.push({ id: 'unnamed', name: '', role: 'band', values: [] });
    for (const lines of Object.values(card.samples)) {
      if (lines['a1']) lines['unnamed'] = { ...lines['a1'], valueId: undefined };
    }
    expect(rowNames(card)).toEqual([
      ['PBMC', 'CPI', '10 µM → 1.11 µM, 1:3 dilution'],
      ['Drug A1 + Drug A2', 'Drug B'],
    ]);
  });

  it('says a dilution made the same way twice once', () => {
    const card = densityPlate();
    for (const lines of Object.values(card.samples)) {
      if (lines['b'] && lines['cells'].amount === '2e4') lines['b'].seriesId = 'sd';
    }
    const twice = { ...series, sd: series.sc };
    const legend = plateLegend(
      card,
      twice,
      lineLayers(card, twice, colorLinesOf(card), board),
      controls,
      board
    );
    expect(legend.rows[1][1].details).toEqual(['30 µM → 3.33 µM, 1:3 dilution']);
  });

  it('counts a control well with nothing else in it as a used well', () => {
    const card = plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [{ id: 'd', name: '', role: 'fill', values: [{ id: 'x', text: 'Drug X' }] }],
      samples: { 'p:A1': { d: { valueId: 'x' } }, 'p:A2': { d: { valueId: 'x' } } },
      control: { 'p:A3': 'nostim' },
    });
    const legend = legendOf(card);
    expect(legend.rows.flat().map(blockShape)).toEqual([
      { name: 'Drug X', details: [], amounts: [], wells: 2 },
    ]);
    expect(legend.controls.map(controlShape)).toEqual([
      { name: 'No stim', wells: 1, added: [], lacking: ['Drug X'] },
    ]);
  });

  it('keys the shades only when something on the plate fades by amount', () => {
    expect(legendOf(densityPlate()).fadesByAmount).toBe(true);
    const card = plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [{ id: 'd', name: '', role: 'fill', values: [{ id: 'x', text: 'Drug X' }] }],
      samples: { 'p:A1': { d: { valueId: 'x' } }, 'p:A2': {} },
    });
    expect(legendOf(card).fadesByAmount).toBe(false);
  });

  it('leaves out what every well holds, said above the plate already', () => {
    const card = plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [{ id: 'cells', name: '', role: 'auto', values: [{ id: 'p', text: 'PBMC' }] }],
      samples: { 'p:A1': { cells: { valueId: 'p' } }, 'p:A2': { cells: { valueId: 'p' } } },
    });
    expect(legendOf(card).rows).toEqual([]);
  });
});

import {
  colorLinesOf,
  indicatorColorOf,
  normalizePlateMap,
  type PlateLine,
  type PlateMap,
  type Protocol,
} from '@odysseus/shared-schemas';

import { calculateBoard } from '../formulas/boardCalculation';

import { plateMapWith } from './fixtures/plateMaps';
import { controlIndicators, lineLayers, plateIndicators, wellStripes } from './plateLayers';
import { sheetOf, plateMapTabs } from './plateMapTabs';
import { wellColors } from './wellContents';

const NO_NAMES = calculateBoard([]);
const NO_SERIES: Protocol['series'] = {};

const line = (id: string, texts: string[], role: PlateLine['role'] = 'auto'): PlateLine => ({
  id,
  name: id,
  role,
  values: texts.map(text => ({ id: `${id}-${text}`, text })),
});

function plateWith(wells: Record<string, Record<string, string>>, lines: PlateLine[]) {
  const cells = Object.fromEntries(
    Object.entries(wells).map(([well, values]) => [
      `p:${well}`,
      Object.fromEntries(
        Object.entries(values).map(([lineId, text]) => [lineId, { valueId: `${lineId}-${text}` }])
      ),
    ])
  );
  return plateMapWith({
    id: 'plate',
    plates: [{ id: 'p', labware: '96', name: '' }],
    lines,
    samples: cells,
  });
}

describe('plate indicators', () => {
  const lines = [
    line('stim', ['Stim X', 'Unstim']),
    line('donors', ['Donor 1', 'Donor 2'], 'stripe'),
    line('targets', ['Raji', 'K562'], 'stripe'),
    line('vehicle', ['DMSO', 'None']),
  ];
  const plateMap = plateWith(
    {
      A1: { stim: 'Stim X', donors: 'Donor 1', targets: 'Raji', vehicle: 'DMSO' },
      A2: { stim: 'Unstim', donors: 'Donor 2', vehicle: 'None' },
      A3: { stim: 'Unstim', donors: 'Donor 2', targets: 'K562', vehicle: 'None' },
    },
    lines
  );
  const layers = lineLayers(plateMap, NO_SERIES, [lines[0]], NO_NAMES);

  it('draws stripes only for the lines set to Stripe, in line order', () => {
    expect(layers.map(layer => layer.role)).toEqual(['fill', 'stripe', 'stripe', 'band']);
    const indicators = plateIndicators(
      plateMap,
      NO_SERIES,
      sheetOf(plateMap, plateMapTabs(plateMap)[0]),
      layers,
      [],
      NO_NAMES,
      true
    );
    const striped = indicators
      .filter(indicator => indicator.kind === 'stripe')
      .map(indicator => indicator.label);
    expect(new Set(striped)).toEqual(new Set(['Donor 1', 'Donor 2', 'Raji', 'K562']));
  });

  it('keeps each stripe line in its own slot, empty where the line is missing', () => {
    const [donor, target] = wellStripes(plateMap, NO_SERIES, 'p:A2', layers);
    expect(donor).toMatchObject({ tint: 100 });
    expect(target).toBeUndefined();
    expect(wellStripes(plateMap, NO_SERIES, 'p:A3', layers)).toHaveLength(2);
  });

  it('fades a stripe along its series', () => {
    const titrated = plateWith(
      { A1: { ratio: 'T cells' }, A2: { ratio: 'T cells' }, A3: { ratio: 'T cells' } },
      [line('ratio', ['T cells'], 'stripe')]
    );
    ['p:A1', 'p:A2', 'p:A3'].forEach((key, step) => {
      Object.assign(titrated.samples[key]['ratio'], { seriesId: 's', seriesPoint: step });
    });
    const tints = ['p:A1', 'p:A2', 'p:A3'].map(
      key =>
        wellStripes(titrated, NO_SERIES, key, lineLayers(titrated, NO_SERIES, [], NO_NAMES))[0]
          ?.tint
    );
    expect(tints).toEqual([100, 65, 30]);
  });

  it('gives a value on a series one band, its range said once', () => {
    const titrated = plateWith(
      {
        A1: { ratio: 'T donor A' },
        A2: { ratio: 'T donor A' },
        B1: { ratio: 'T donor B' },
        B2: { ratio: 'T donor B' },
      },
      [line('ratio', ['T donor A', 'T donor B'], 'stripe')]
    );
    const seriesById: Protocol['series'] = {
      s: { top: '8:1', unit: 'N:N', dilutionFactor: '2' },
    };
    for (const [key, step] of [
      ['p:A1', 0],
      ['p:A2', 1],
      ['p:B1', 0],
      ['p:B2', 1],
    ] as const) {
      Object.assign(titrated.samples[key]['ratio'], { seriesId: 's', seriesPoint: step });
    }
    const layered = lineLayers(titrated, seriesById, [], NO_NAMES);
    const indicators = plateIndicators(
      titrated,
      seriesById,
      sheetOf(titrated, plateMapTabs(titrated)[0]),
      layered,
      [],
      NO_NAMES,
      true
    );
    expect(indicators.map(indicator => [indicator.label, indicator.text])).toEqual([
      ['T donor A', 'T donor A'],
      ['T donor B', 'T donor B'],
    ]);
  });

  it('keeps different plain amounts apart, saying only the amount when the line holds one name', () => {
    const dosed = plateWith({ A1: { drug: 'Drug X' }, A2: { drug: 'Drug X' } }, [
      line('drug', ['Drug X'], 'band'),
    ]);
    Object.assign(dosed.samples['p:A1']['drug'], { amount: '10', unit: 'µM' });
    Object.assign(dosed.samples['p:A2']['drug'], { amount: '5', unit: 'µM' });
    const indicators = plateIndicators(
      dosed,
      NO_SERIES,
      sheetOf(dosed, plateMapTabs(dosed)[0]),
      lineLayers(dosed, NO_SERIES, [], NO_NAMES),
      [],
      NO_NAMES,
      true
    );
    expect(indicators.map(indicator => indicator.text)).toEqual(['10 µM', '5 µM']);
  });

  it('keeps the name on a label when the line holds several names at several amounts', () => {
    const dosed = plateWith({ A1: { drug: 'Drug X' }, A2: { drug: 'Drug Y' } }, [
      line('drug', ['Drug X', 'Drug Y'], 'band'),
    ]);
    Object.assign(dosed.samples['p:A1']['drug'], { amount: '10', unit: 'µM' });
    Object.assign(dosed.samples['p:A2']['drug'], { amount: '5', unit: 'µM' });
    const indicators = plateIndicators(
      dosed,
      NO_SERIES,
      sheetOf(dosed, plateMapTabs(dosed)[0]),
      lineLayers(dosed, NO_SERIES, [], NO_NAMES),
      [],
      NO_NAMES,
      true
    );
    expect(indicators.map(indicator => indicator.text)).toEqual([
      'Drug X · 10 µM',
      'Drug Y · 5 µM',
    ]);
  });

  it('colors a well stronger the more of it there is', () => {
    const [cells] = [line('cells', ['Raji'])];
    const plated = plateWith(
      { A1: { cells: 'Raji' }, A2: { cells: 'Raji' }, A3: { cells: 'Raji' } },
      [{ ...cells, values: [{ ...cells.values[0], color: '#6fa8e8' }] }]
    );
    for (const [well, amount] of [
      ['A1', '2e4'],
      ['A2', '4e4'],
      ['A3', '8e4'],
    ]) {
      Object.assign(plated.samples[`p:${well}`]['cells'], { amount, unit: 'cells' });
    }
    const tints = ['p:A1', 'p:A2', 'p:A3'].map(
      key => wellColors(plated, NO_SERIES, key, plated.lines, [])[0]?.tint ?? 0
    );
    expect(tints).toEqual([...tints].sort((a, b) => a - b));
    expect(new Set(tints).size).toBe(3);
  });

  it('shades the marks of each amount like the wells, stronger the more of it there is', () => {
    const marked = plateWith(
      { A1: { cells: 'Raji' }, A2: { cells: 'Raji' }, A3: { cells: 'Raji' } },
      [line('cells', ['Raji'], 'band')]
    );
    for (const [well, amount] of [
      ['A1', '2e4'],
      ['A2', '4e4'],
      ['A3', '8e4'],
    ]) {
      Object.assign(marked.samples[`p:${well}`]['cells'], { amount, unit: 'cells' });
    }
    const sheet = sheetOf(marked, plateMapTabs(marked)[0]);
    const layered = lineLayers(marked, NO_SERIES, [], NO_NAMES);
    const shades = plateIndicators(marked, NO_SERIES, sheet, layered, [], NO_NAMES, true).map(
      ({ shade }) => shade
    );
    expect(shades).toEqual([30, 65, 100]);
  });

  it('labels control wells by the control on a plate too small to print in, and the fill there leaves them', () => {
    const tiny = plateWith(
      { A1: { cells: 'Raji' }, A2: { cells: 'Raji' }, A3: { cells: 'Raji' } },
      [line('cells', ['Raji'], 'fill')]
    );
    tiny.plates = [{ id: 'p', labware: '384', name: '' }];
    tiny.control = { 'p:A3': 'unstim' };
    const sheet = sheetOf(tiny, plateMapTabs(tiny)[0]);
    const layered = lineLayers(tiny, NO_SERIES, colorLinesOf(tiny), NO_NAMES);
    const unstim = { id: 'unstim', name: 'Unstimulated', color: '#7f8794' };
    const fill = plateIndicators(tiny, NO_SERIES, sheet, layered, [unstim], NO_NAMES, false);
    expect(
      fill.flatMap(({ clusters }) => clusters.flatMap(({ cells }) => cells.map(({ col }) => col)))
    ).toEqual([0, 1]);
    expect(controlIndicators(tiny, [unstim], sheet)).toMatchObject([
      { kind: 'fill', label: 'Unstimulated', color: '#7f8794' },
    ]);
  });

  it('marks each well of a scattered line in the well, or on its border when wells print nothing', () => {
    const scattered = plateWith({ A1: { drug: 'Drug X' }, C3: { drug: 'Drug Y' } }, [
      line('drug', ['Drug X', 'Drug Y'], 'band'),
    ]);
    const sheet = sheetOf(scattered, plateMapTabs(scattered)[0]);
    const layered = lineLayers(scattered, NO_SERIES, [], NO_NAMES);
    const placesWhen = (printsInWells: boolean) =>
      plateIndicators(scattered, NO_SERIES, sheet, layered, [], NO_NAMES, printsInWells).flatMap(
        indicator => indicator.clusters.map(cluster => cluster.place)
      );
    expect(placesWhen(true)).toEqual(['inWell', 'inWell']);
    expect(placesWhen(false)).toEqual(['wellBorder', 'wellBorder']);
  });

  it('labels a fill value with no dose when wells print nothing, and keeps hidden indicator parts', () => {
    const dosed = plateWith(
      { A1: { stim: 'Stim X' }, A2: { stim: 'Unstim' }, B2: { stim: 'Unstim' } },
      [line('stim', ['Stim X', 'Unstim'])]
    );
    Object.assign(dosed.samples['p:A1']['stim'], { amount: '10', unit: 'µM' });
    dosed.lines[0].hiddenIndicators = ['outline'];
    const sheet = sheetOf(dosed, plateMapTabs(dosed)[0]);
    const layered = lineLayers(dosed, NO_SERIES, [dosed.lines[0]], NO_NAMES);
    expect(plateIndicators(dosed, NO_SERIES, sheet, layered, [], NO_NAMES, true)).toEqual([]);
    const [label] = plateIndicators(dosed, NO_SERIES, sheet, layered, [], NO_NAMES, false);
    expect(label).toMatchObject({ kind: 'fill', label: 'Unstim', showsOutline: false });
  });

  it('fills the wells with the line that has a series', () => {
    const titrated = plateWith(
      { A1: { donors: 'Donor 1', stim: 'Stim X' }, A2: { donors: 'Donor 2', stim: 'Stim X' } },
      [line('donors', ['Donor 1', 'Donor 2']), line('stim', ['Stim X'])]
    );
    titrated.samples['p:A1']['stim'].seriesId = 's';
    expect(colorLinesOf(titrated).map(line => line.id)).toEqual(['stim']);
  });

  it('fills each drug titrated in its own wells, not just the first', () => {
    const drugs = plateWith(
      {
        A1: { donors: 'Donor 1', a: 'Drug A' },
        A2: { donors: 'Donor 1', b: 'Drug B' },
        A3: { donors: 'Donor 1', c: 'Drug C' },
      },
      [
        line('donors', ['Donor 1'], 'stripe'),
        line('a', ['Drug A'], 'fill'),
        line('b', ['Drug B'], 'fill'),
        line('c', ['Drug C']),
      ]
    );
    drugs.samples['p:A3']['c'].seriesId = 's';
    const colorLines = colorLinesOf(drugs);
    expect(colorLines.map(line => line.id)).toEqual(['a', 'b', 'c']);
    expect(
      lineLayers(drugs, NO_SERIES, colorLines, NO_NAMES).map(({ line, role }) => [line.id, role])
    ).toEqual([
      ['donors', 'stripe'],
      ['a', 'fill'],
      ['b', 'fill'],
      ['c', 'fill'],
    ]);
  });

  it('fills with both drugs where two titrate across each other, splitting the wells they share', () => {
    const checkerboard = plateWith(
      { A1: { a: 'Drug A', b: 'Drug B' }, A2: { a: 'Drug A', b: 'Drug B' }, A3: { b: 'Drug B' } },
      [line('a', ['Drug A']), line('b', ['Drug B'], 'fill')]
    );
    checkerboard.samples['p:A1']['a'].seriesId = 's';
    normalizePlateMap(checkerboard);
    const colorLines = colorLinesOf(checkerboard);
    expect(colorLines.map(line => line.id)).toEqual(['b', 'a']);
    expect(
      lineLayers(checkerboard, NO_SERIES, colorLines, NO_NAMES).map(({ role }) => role)
    ).toEqual(['fill', 'fill']);
    expect(
      ['p:A1', 'p:A2', 'p:A3'].map(
        key => wellColors(checkerboard, NO_SERIES, key, colorLines, []).length
      )
    ).toEqual([2, 2, 1]);
  });

  it('fades a typed list of doses by size, whatever order they were typed in', () => {
    const typed = plateWith({ A1: { d: 'Drug A' }, A2: { d: 'Drug A' }, A3: { d: 'Drug A' } }, [
      line('d', ['Drug A'], 'stripe'),
    ]);
    ['p:A1', 'p:A2', 'p:A3'].forEach((key, step) => {
      Object.assign(typed.samples[key]['d'], { seriesId: 't', seriesPoint: step });
    });
    const seriesById: Protocol['series'] = { t: { typedValues: ['1 µM', '100 µM', '10 µM'] } };
    const layered = lineLayers(typed, seriesById, [], NO_NAMES);
    const tints = ['p:A1', 'p:A2', 'p:A3'].map(
      key => wellStripes(typed, seriesById, key, layered)[0]?.tint
    );
    expect(tints).toEqual([30, 100, 65]);
    const [indicator] = plateIndicators(
      typed,
      seriesById,
      sheetOf(typed, plateMapTabs(typed)[0]),
      layered,
      [],
      NO_NAMES,
      true
    );
    expect(indicator.text).toBe('Drug A');
  });

  it('splits a well in the order of the plate’s lines', () => {
    const crossed = plateWith({ A1: { a: 'Drug A', b: 'Drug B' }, A2: { a: 'Drug A' } }, [
      line('a', ['Drug A']),
      line('b', ['Drug B'], 'fill'),
    ]);
    crossed.samples['p:A1']['a'].seriesId = 's';
    crossed.samples['p:A2']['a'] = { valueId: 'a-Drug A', seriesId: 's', seriesPoint: 1 };
    normalizePlateMap(crossed);
    const colorLines = colorLinesOf(crossed);
    expect(colorLines.map(each => each.id)).toEqual(['b', 'a']);
    const [drugA, drugB] = crossed.lines.map(({ values }) => values[0].color);
    expect(wellColors(crossed, NO_SERIES, 'p:A1', colorLines, []).map(part => part?.color)).toEqual(
      [drugA, drugB]
    );
  });

  it('labels a control whose wells hold nothing else', () => {
    const blank = plateWith({}, []);
    blank.plates = [{ id: 'p', labware: '384', name: '' }];
    blank.control = { 'p:A1': 'blank' };
    const sheet = sheetOf(blank, plateMapTabs(blank)[0]);
    const control = { id: 'blank', name: 'Blank', color: '#7f8794' };
    expect(controlIndicators(blank, [control], sheet)).toMatchObject([{ label: 'Blank' }]);
  });

  it('fills with every picked Fill, each in its own part of the wells they share', () => {
    const overlapping = plateWith({ A1: { a: 'Drug A', b: 'Drug B' }, A2: { a: 'Drug A' } }, [
      line('a', ['Drug A'], 'fill'),
      line('b', ['Drug B'], 'fill'),
    ]);
    normalizePlateMap(overlapping);
    const colorLines = colorLinesOf(overlapping);
    expect(colorLines.map(line => line.id)).toEqual(['a', 'b']);
    const [drugA, drugB] = overlapping.lines.map(({ values }) => values[0].color);
    expect(drugA).not.toBe(drugB);
    expect(
      wellColors(overlapping, NO_SERIES, 'p:A1', colorLines, []).map(part => part?.color)
    ).toEqual([drugA, drugB]);
  });
});

describe('plate colors', () => {
  it('gives a value added after a clear a color no other band shows', () => {
    const plateMap: PlateMap = {
      ...plateWith({ A1: { d: 'D1' }, A2: { d: 'D2' }, A3: { d: 'D3' } }, [
        line('d', ['D1', 'D2', 'D3'], 'stripe'),
      ]),
      seriesDirections: {},
    };
    normalizePlateMap(plateMap);
    const colorOf = (text: string) =>
      indicatorColorOf(
        plateMap,
        plateMap.lines[0].values.find(value => value.text === text)
      );
    const [d1, d3] = [colorOf('D1'), colorOf('D3')];
    delete plateMap.samples['p:A2'];
    normalizePlateMap(plateMap);
    plateMap.lines[0].values.push({ id: 'd-D4', text: 'D4' });
    plateMap.samples['p:A4'] = { d: { valueId: 'd-D4' } };
    normalizePlateMap(plateMap);
    expect([colorOf('D1'), colorOf('D3')]).toEqual([d1, d3]);
    expect([d1, d3]).not.toContain(colorOf('D4'));
  });

  it('fills with colors no band starts with', () => {
    const numbers = [1, 2, 3, 4, 5, 6, 7, 8];
    const plateMap: PlateMap = {
      ...plateWith(
        Object.fromEntries(
          numbers.map(number => [`A${number}`, { drug: `Drug ${number}`, donor: `D${number}` }])
        ),
        [
          line(
            'drug',
            numbers.map(number => `Drug ${number}`),
            'fill'
          ),
          line(
            'donor',
            numbers.map(number => `D${number}`),
            'band'
          ),
        ]
      ),
      seriesDirections: {},
    };
    normalizePlateMap(plateMap);
    const [fills, bands] = plateMap.lines.map(({ values }) =>
      values.map(value => indicatorColorOf(plateMap, value))
    );
    expect(new Set([...fills, ...bands]).size).toBe(16);
  });

  it('colors a plate whose wells another plate’s color line never reaches', () => {
    const plateMap = plateWith({ A1: { stim: 'Stim X' }, A2: { stim: 'Stim X' } }, [
      line('stim', ['Stim X']),
      line('donors', ['Donor 1', 'Donor 2']),
    ]);
    plateMap.plates.push({ id: 'q', labware: '96', name: '' });
    plateMap.samples['p:A1']['stim'].seriesId = 's';
    plateMap.samples['q:A1'] = { donors: { valueId: 'donors-Donor 1' } };
    plateMap.samples['q:A2'] = { donors: { valueId: 'donors-Donor 2' } };
    expect(colorLinesOf(plateMap).map(colorLine => colorLine.id)).toEqual(['stim', 'donors']);
  });

  it('colors a name like Untreated as any other, since wells become controls only by name in Control', () => {
    const plateMap = plateWith({ A1: { stim: 'Untreated' }, A2: { stim: 'Stim X' } }, [
      line('stim', ['Untreated', 'Stim X'], 'fill'),
    ]);
    normalizePlateMap(plateMap);
    const [untreated, stim] = plateMap.lines[0].values.map(value => value.color);
    expect(untreated).not.toBe('#7d8494');
    expect(untreated).not.toBe(stim);
  });

  it('leaves a lone plate’s second varying line as it is', () => {
    const plateMap = plateWith(
      { A1: { a: 'Drug A' }, A2: { a: 'Drug B' }, B1: { b: 'Donor 1' }, B2: { b: 'Donor 2' } },
      [line('a', ['Drug A', 'Drug B']), line('b', ['Donor 1', 'Donor 2'])]
    );
    expect(colorLinesOf(plateMap).map(colorLine => colorLine.id)).toEqual(['a']);
  });
});

import { produce } from 'immer';

import { useWorkbenchStore } from '../../stores/workbenchStore';
import { nameKey } from '../formulas/boardCalculation';
import { nameUsage } from '../formulas/nameUsage';
import { displayValue } from '../formulas/quantities';
import { EMPTY_LAB_MEMORY } from '../materials/labMemory';
import { materialFromGuess } from '../materials/materialItems';
import { materialsById } from '../materials/materialLookup';
import { newPlateMap } from '../plateMap/plateMapEdits';
import { wellAmount } from '../plateMap/plateSeries';
import { removeSeriesEverywhere, setSeriesNumber, startSeries } from '../plateMap/seriesEdits';
import { blankProtocol } from '../protocolFile/blankProtocol';
import { addRoutedValue, removeValue } from '../values/valueEdits';
import { routedValueGuess, routeValueLine, rowValueGuess } from '../values/valueRouting';
import { writeValueSource, writeValueSourceUnit } from '../values/valueSources';
import { buildValueTable } from '../values/valueTable';

import type { MaterialItem, Protocol, ProtocolSeries } from '@odysseus/shared-schemas';

const material = (
  id: string,
  name: string,
  values: Record<string, [value: string, unit: string]> = {},
  [group, type] = ['chem', 'Drug or inhibitor']
): MaterialItem => {
  const item = materialFromGuess(
    { group, type, name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  item.id = id;
  for (const [key, [value, unit]] of Object.entries(values)) {
    item.values[key] = value;
    item.units[key] = unit;
    if (!item.shownFields.includes(key)) item.shownFields.push(key);
  }
  return item;
};

const drugX = () => material('x', 'Drug X', { 'stock-concentration': ['10', 'µM'] });
const lenti = () =>
  material('v', 'Lenti-GFP', { 'titer-per-ml': ['2e8', 'TU/mL'] }, ['bio', 'Virus or vector']);

const store = () => useWorkbenchStore.getState();
const edit = (change: (draft: Protocol) => void) => store().updateProtocol(change);
const addValues = (...lines: string[]) => {
  for (const text of lines) {
    edit(draft => {
      const routed = routeValueLine(draft, text);
      if (routed) addRoutedValue(draft, routed);
    });
  }
};

function paint(draft: Protocol, seriesId: string, subject = 'Drug X', row = 'A', points = 4) {
  const [plateMap] = draft.plateMaps;
  const lineId = `line-${subject}`;
  if (!plateMap.lines.some(line => line.id === lineId)) {
    plateMap.lines.push({
      id: lineId,
      name: '',
      role: 'auto',
      values: [{ id: `value-${subject}`, text: subject }],
    });
  }
  for (let point = 0; point < points; point++) {
    const lines = (plateMap.samples[`p:${row}${point + 1}`] ??= {});
    lines[lineId] = { valueId: `value-${subject}`, seriesId, seriesPoint: point };
  }
}

const open = (fill: (draft: Protocol) => void = () => undefined) =>
  store().openProtocol(
    produce(blankProtocol(), draft => {
      draft.materials.items = [drugX()];
      draft.plateMaps.push({
        ...newPlateMap(),
        id: 'map',
        plates: [{ id: 'p', labware: '96', name: '' }],
      });
      draft.values.items = [
        { id: 'well-volume', name: 'Total well vol.', value: '80', unit: 'µL' },
        { id: 'volume', name: 'Dilution vol./well', value: '20', unit: 'µL' },
      ];
      fill(draft);
    }),
    'dilutions.json'
  );

const start = (materialId = 'x') => {
  let id = '';
  edit(draft => {
    id = startSeries(draft, materialId);
  });
  return id;
};

const seriesAt = (id: string) => {
  const series = store().protocol.series[id];
  if (!series || !('top' in series)) throw new Error(`no ${id}`);
  const { top, unit, dilutionFactor, points, replicates } = series;
  return { top, unit, dilutionFactor, points, replicates };
};
const answer = (name: string) => {
  const { board } = store();
  const entry = board.names.get(nameKey(name));
  const result = entry && board.results.get(entry.id);
  if (!entry) return undefined;
  if (!result) return entry.kind === 'value' ? displayValue(entry.value, entry.unit) : entry.kind;
  return result.status === 'ok' ? result.output.text : result.message;
};
const problems = () =>
  [...store().board.results.values()].flatMap(result =>
    result.status === 'error' ? [result.message] : []
  );
const wells = (subject = 'Drug X', row = 'A', points = 3) => {
  const { protocol, board } = store();
  const [plateMap] = protocol.plateMaps;
  const line = plateMap.lines.find(candidate => candidate.id === `line-${subject}`);
  if (!line) throw new Error(`no ${subject}`);
  return Array.from({ length: points }, (_, point) => {
    const found = wellAmount(plateMap, protocol.series, `p:${row}${point + 1}`, line, board);
    return found?.amount ? displayValue(found.amount, found.unit) : '';
  });
};
const valuesItem = (name: string) => {
  const item = store().protocol.values.items.find(
    candidate => 'name' in candidate && nameKey(candidate.name) === nameKey(name)
  );
  if (!item || !('name' in item)) return undefined;
  return item;
};
const amountOf = (name: string) => {
  const item = valuesItem(name);
  return item && displayValue(item.value, item.unit);
};
const setItem = (name: string, change: { value?: string; unit?: string }) =>
  edit(draft => {
    const itemId = valuesItem(name)?.id ?? '';
    const source = { kind: 'item', itemId } as const;
    if (change.value !== undefined) writeValueSource(draft, source, change.value);
    if (change.unit !== undefined) writeValueSourceUnit(draft, source, change.unit);
  });
const rowsOf = (name: string) => {
  const { protocol, board } = store();
  const groups = buildValueTable(protocol, {
    materials: materialsById(protocol.materials.items),
    board,
    needs: [],
    unsortedNames: [],
  });
  return groups.flatMap(group => group.rows).filter(row => row.name === name);
};
const cellsOf = (name: string, label: string) =>
  rowsOf(name)
    .flatMap(row => row.cells)
    .filter(cell => cell.label === label);

describe('a dilution whose top names a value', () => {
  const startConc = (unit: string) => [
    { id: 'start', name: 'Start conc.', value: unit === '1:N' ? '100' : '300', unit },
  ];
  const openNamed = (unit: string, leftUnit: string, dilutionFactor = '3') =>
    open(draft => {
      draft.values.items.push(...startConc(unit));
      draft.series['s'] = { top: 'Start conc.', unit: leftUnit, dilutionFactor };
      paint(draft, 's');
    });

  it.each(['', 'nM', 'µg/mL', '1:N', 'N:N', 'MOI'])(
    'reads the value’s unit in the wells and the stock when "%s" was left on the dilution',
    left => {
      openNamed('nM', left);
      expect(wells()).toEqual(['300 nM', '100 nM', '33.3 nM']);
      expect(answer('Drug X stock to take')).toBe('3.6 µL');
      expect(seriesAt('s').unit).toBe('');
    }
  );

  it('makes a 1:N named top from undiluted stock', () => {
    openNamed('1:N', 'nM', '2');
    expect(wells()).toEqual(['1:100', '1:200', '1:400']);
    expect(answer('Drug X top working conc.')).toBe('1:25');
    expect(answer('Drug X stock to take')).toBe('1.6 µL');
  });

  it('gives the value the unit picked beside its name', () => {
    openNamed('', '');
    expect(wells()[0]).toBe('300');
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: ['s'], field: 'top' }, 'nM')
    );
    expect(amountOf('Start conc.')).toBe('300 nM');
    expect(wells()[0]).toBe('300 nM');
    expect(answer('Drug X stock to take')).toBe('3.6 µL');
  });

  it('reads a calculation’s worked-out unit, and leaves the calculation alone', () => {
    open(draft => {
      draft.calculations.items.push({
        id: 'calc',
        name: 'Start conc.',
        formula: '3 µM ÷ 10',
        unit: 'auto',
      });
      draft.series['s'] = { top: 'Start conc.', unit: 'µg/mL', dilutionFactor: '3' };
      paint(draft, 's');
    });
    const calculations = store().protocol.calculations;
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: ['s'], field: 'top' }, 'mM')
    );
    expect(wells()).toEqual(['300 nM', '100 nM', '33.3 nM']);
    expect(answer('Drug X stock to take')).toBe('3.6 µL');
    expect(store().protocol.calculations).toEqual(calculations);
    expect(seriesAt('s').unit).toBe('');
  });
});

describe('an MOI named in Values', () => {
  const openVirus = (series: ProtocolSeries, value: [string, string, string]) =>
    open(draft => {
      draft.materials.items.push(lenti());
      draft.values.items.push({ id: 'start', name: value[0], value: value[1], unit: value[2] });
      draft.series['s'] = series;
      paint(draft, 's', 'Lenti-GFP');
    });

  it('makes no dilution prep for the virus, like a typed MOI', () => {
    openVirus({ top: 'Top MOI', unit: '', dilutionFactor: '3' }, ['Top MOI', '10', 'MOI']);
    expect(wells('Lenti-GFP')).toEqual(['MOI 10', 'MOI 3.33', 'MOI 1.11']);
    expect(answer('Lenti-GFP transfer')).toBeUndefined();
  });

  it('keeps the prep of a 300 nM top on a dilution once left on MOI', () => {
    openVirus({ top: 'Start conc.', unit: 'MOI', dilutionFactor: '3' }, [
      'Start conc.',
      '300',
      'nM',
    ]);
    expect(wells('Lenti-GFP')[0]).toBe('300 nM');
    expect(answer('Lenti-GFP transfer')).toBe('10 µL');
  });
});

describe('numbers the drug’s row in Values holds before its dilution', () => {
  const AHEAD = [
    'Drug X top conc. 300 nM',
    'Drug X dil. factor 3',
    'Drug X points 8',
    'Drug X replicates 2',
  ];
  const filled = { top: '300', unit: 'nM', dilutionFactor: '3', points: '8', replicates: '2' };

  it('fill a dilution started on the card', () => {
    open();
    addValues(...AHEAD);
    expect(seriesAt(start())).toEqual(filled);
    expect(answer('Drug X stock to take')).toBe('7.2 µL');
    expect(problems()).toEqual([]);
  });

  it('fill one that was there first', () => {
    open();
    const id = start();
    addValues(...AHEAD);
    expect(seriesAt(id)).toEqual(filled);
    expect(problems()).toEqual([]);
  });

  it('fill one painted on a plate, wells included', () => {
    open();
    addValues(...AHEAD);
    edit(draft => {
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '' };
      paint(draft, 's');
    });
    expect(seriesAt('s')).toEqual(filled);
    expect(wells()).toEqual(['300 nM', '100 nM', '33.3 nM']);
  });

  it.each([
    ['Drug X top dil. 1:100', { top: '100', unit: '1:N' }],
    ['Drug X top amount 5 ng', { top: '5', unit: 'ng' }],
    ['Drug X dil. factor 1:3', { dilutionFactor: '3' }],
  ])('read %s', (line, expected) => {
    open();
    addValues(line);
    expect(seriesAt(start())).toMatchObject(expected);
    expect(problems().filter(problem => problem.startsWith('Rename'))).toEqual([]);
  });

  it('change the dilution when changed in Values, and the other way round', () => {
    open();
    addValues(...AHEAD);
    const id = start();
    setItem('Top conc.', { value: '500' });
    setItem('Top conc.', { unit: 'pM' });
    setItem('Points', { value: '6' });
    expect(seriesAt(id)).toMatchObject({ top: '500', unit: 'pM', points: '6' });
    edit(draft => {
      setSeriesNumber(draft, id, 'top', '200');
      setSeriesNumber(draft, id, 'dilutionFactor', '4');
      setSeriesNumber(draft, id, 'replicates', '3');
    });
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: [id], field: 'top' }, 'nM')
    );
    expect(amountOf('Top conc.')).toBe('200 nM');
    expect(amountOf('Dil. factor')).toBe('4');
    expect(amountOf('Replicates')).toBe('3');
  });

  it('get a unit from the dilution when they have none', () => {
    open();
    addValues('Drug X top conc. 300');
    const id = start();
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: [id], field: 'top' }, 'nM')
    );
    expect(amountOf('Top conc.')).toBe('300 nM');
  });

  it('clear in both places at once', () => {
    open();
    addValues(...AHEAD);
    const id = start();
    edit(draft => setSeriesNumber(draft, id, 'top', ''));
    expect(valuesItem('Top conc.')?.value).toBe('');
    addValues('Drug X top conc. 5 nM');
    setItem('Dil. factor', { value: '' });
    expect(seriesAt(id).dilutionFactor).toBe('');
  });

  it('show once on the drug’s row', () => {
    open();
    addValues(...AHEAD);
    edit(draft => {
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '' };
      paint(draft, 's');
    });
    for (const label of ['Top conc.', 'Dil. factor', 'Points', 'Replicates']) {
      expect([label, cellsOf('Drug X', label).length]).toEqual([label, 1]);
    }
    expect(cellsOf('Drug X', 'Points')[0]).toMatchObject({ value: '8', canRemove: false });
    edit(draft => setSeriesNumber(draft, 's', 'points', ''));
    expect(cellsOf('Drug X', 'Points').map(cell => cell.value)).toEqual(['4']);
  });

  it('can still be removed from the row while blank', () => {
    open(draft => {
      draft.values.rows.push({ id: 'row', materialId: 'x' });
      draft.values.items.push({ id: 'own', row: 'row', name: 'Points', value: '', unit: '' });
    });
    start();
    expect(cellsOf('Drug X', 'Points')).toMatchObject([{ id: 'own', canRemove: true }]);
  });

  it('show once when they were named for the drug before it was listed', () => {
    open(draft => {
      draft.materials.items = [];
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '3' };
      paint(draft, 's', 'Drug Y');
    });
    addValues('Drug Y top conc. 300 nM');
    edit(draft => {
      draft.materials.items.push(material('y', 'Drug Y', { 'stock-concentration': ['10', 'µM'] }));
    });
    expect(seriesAt('s')).toMatchObject({ top: '300', unit: 'nM' });
    expect(wells('Drug Y')[0]).toBe('300 nM');
    expect(valuesItem('Drug Y top conc.')).toMatchObject({ value: '300', unit: 'nM' });
    expect(cellsOf('Drug Y', 'Top conc.')).toEqual([]);
  });

  it('stay in Values when the dilution is removed, and fill the next one', () => {
    open();
    addValues(...AHEAD);
    const id = start();
    edit(draft => removeSeriesEverywhere(draft, [id]));
    expect(amountOf('Top conc.')).toBe('300 nM');
    expect(seriesAt(start())).toEqual(filled);
  });

  it('count the dilution as using them', () => {
    open();
    addValues(...AHEAD);
    start();
    const { protocol, board } = store();
    const ids = ['Top conc.', 'Dil. factor', 'Points', 'Replicates'].map(
      name => valuesItem(name)?.id ?? ''
    );
    const usage = nameUsage(protocol, board, ids);
    expect(ids.map(id => usage.get(id)?.dilutionCount)).toEqual([1, 1, 1, 1]);
  });

  it('take an amount typed with its unit in the dilution', () => {
    open();
    addValues('Drug X top conc. 300 nM');
    const id = start();
    edit(draft => setSeriesNumber(draft, id, 'top', '5 µM'));
    expect(amountOf('Top conc.')).toBe('5 µM');
    expect(answer('Drug X top conc.')).toBe('5 µM');
  });

  it('leave a top that names another value alone', () => {
    open(draft => {
      draft.values.items.push({ id: 'start', name: 'Start conc.', value: '1', unit: 'µM' });
    });
    addValues('Drug X top conc. 300 nM');
    const id = start();
    edit(draft => setSeriesNumber(draft, id, 'top', 'Start conc.'));
    expect(seriesAt(id)).toMatchObject({ top: '{Start conc.|start}', unit: '' });
    expect(amountOf('Top conc.')).toBe('300 nM');
  });

  it('are not borrowed by a second dilution of the drug, painted or not', () => {
    open();
    addValues(...AHEAD);
    const first = start();
    const second = start();
    expect(seriesAt(second)).toMatchObject({ top: '', dilutionFactor: '' });
    edit(draft => {
      setSeriesNumber(draft, second, 'top', '5');
      setSeriesNumber(draft, second, 'dilutionFactor', '2');
      paint(draft, second);
    });
    expect(seriesAt(first)).toEqual(filled);
    expect(amountOf('Top conc.')).toBe('300 nM');
    setItem('Top conc.', { value: '100' });
    expect([seriesAt(first).top, seriesAt(second).top]).toEqual(['100', '5']);
    expect(problems().filter(problem => problem.startsWith('Rename'))).toEqual([]);
    expect(answer('Drug X top conc.')).toBe('100 nM');
    expect(answer('Drug X top amount 2')).toBe('5');
  });

  it('lose neither number when a file holds two different ones', () => {
    open(draft => {
      draft.values.rows.push({ id: 'row', materialId: 'x' });
      draft.values.items.push({
        id: 'own',
        row: 'row',
        name: 'Top conc.',
        value: '300',
        unit: 'nM',
      });
      draft.series['s'] = { top: '500', unit: 'nM', dilutionFactor: '3' };
      paint(draft, 's');
    });
    expect([seriesAt('s').top, amountOf('Top conc.')]).toEqual(['500', '300 nM']);
    expect(wells()[0]).toBe('500 nM');
    expect(answer('Drug X top working conc.')).toBe('2 µM');
    expect(cellsOf('Drug X', 'Top conc.').map(cell => cell.value)).toEqual(['300', '500']);
    expect(problems()).toEqual([]);
  });

  it('go with the dilution once the row lets go of them', () => {
    open();
    addValues(...AHEAD);
    const id = start();
    edit(draft => removeValue(draft, valuesItem('Top conc.')?.id ?? ''));
    expect(seriesAt(id).top).toBe('300');
    expect(cellsOf('Drug X', 'Top conc.').map(cell => cell.value)).toEqual(['300']);
  });
});

describe('numbers in Assay setup with no drug in their name', () => {
  const GENERAL = ['Top conc. 300 nM', 'Dil. factor 3', 'Points 4', 'Replicates 2'];

  it('are read by every dilution whose drug has none of its own', () => {
    open(draft => {
      draft.materials.items.push(material('y', 'Drug Y', { 'stock-concentration': ['10', 'µM'] }));
    });
    addValues(...GENERAL);
    const [first, second, other] = [start('x'), start('x'), start('y')];
    for (const id of [first, second, other]) {
      expect(seriesAt(id)).toMatchObject({ top: '', unit: '', dilutionFactor: '' });
    }
    expect(answer('Drug X stock to take')).toBe('7.2 µL');
    expect(answer('Drug X stock to take 2')).toBe('7.2 µL');
    expect(answer('Drug Y stock to take')).toBe('7.2 µL');
    setItem('Top conc.', { value: '150' });
    expect(answer('Drug Y stock to take')).toBe('3.6 µL');
    expect(problems()).toEqual([]);
  });

  it('fill the wells', () => {
    open(draft => {
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '' };
      paint(draft, 's');
    });
    addValues(...GENERAL);
    expect(wells()).toEqual(['300 nM', '100 nM', '33.3 nM']);
    setItem('Dil. factor', { value: '10' });
    expect(wells()).toEqual(['300 nM', '30 nM', '3 nM']);
  });

  it('come after the drug’s own and before what the plate counts', () => {
    open(draft => {
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '' };
      paint(draft, 's');
    });
    expect(answer('Drug X points')).toBe('count');
    addValues('Points 6', 'Top conc. 300 nM', 'Dil. factor 3');
    expect(answer('Drug X points')).toBe('6');
    edit(draft => setSeriesNumber(draft, 's', 'points', '8'));
    expect(answer('Drug X points')).toBe('8');
    expect(amountOf('Points')).toBe('6');
    edit(draft => setSeriesNumber(draft, 's', 'points', ''));
    expect(answer('Drug X points')).toBe('6');
  });

  it('give way to a number typed over them, which keeps their unit until another is picked', () => {
    open();
    addValues(...GENERAL);
    const [first, second, third] = [start(), start(), start()];
    edit(draft => setSeriesNumber(draft, first, 'top', '5'));
    edit(draft => setSeriesNumber(draft, first, 'top', '50'));
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: [second], field: 'top' }, 'µM')
    );
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: [third], field: 'top' }, 'MOI')
    );
    expect([first, second, third].map(seriesAt)).toMatchObject([
      { top: '50', unit: 'nM' },
      { top: '300', unit: 'µM' },
      { top: '', unit: 'MOI' },
    ]);
    expect(amountOf('Top conc.')).toBe('300 nM');
    edit(draft => setSeriesNumber(draft, first, 'top', ''));
    expect(answer('Drug X top conc.')).toBe('300 nM');
  });

  it('give way to an amount typed with its own unit', () => {
    open(draft => {
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '' };
      paint(draft, 's');
    });
    addValues(...GENERAL);
    for (const typed of ['5', '5 ', '5 µ', '5 µM']) {
      edit(draft => setSeriesNumber(draft, 's', 'top', typed));
    }
    expect(wells()).toEqual(['5 µM', '1.67 µM', '0.556 µM']);
    expect(answer('Drug X top conc.')).toBe('5 µM');
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: ['s'], field: 'top' }, 'nM')
    );
    expect(wells()[0]).toBe('5 nM');
  });

  it('let the drug get its own number in Values too', () => {
    open();
    addValues(...GENERAL);
    const id = start();
    const { protocol, board } = store();
    const routed = routeValueLine(protocol, 'Drug X top conc. 500 nM');
    expect(routed && routedValueGuess(routed, board.names).isTaken).toBe(false);
    expect(rowValueGuess('Top conc. 500 nM', 'Drug X', board.names)?.isTaken).toBe(false);
    addValues('Drug X top conc. 500 nM');
    expect(seriesAt(id)).toMatchObject({ top: '500', unit: 'nM' });
    expect(cellsOf('Drug X', 'Top conc.').map(cell => cell.value)).toEqual(['500']);
    const added = store();
    expect(routed && routedValueGuess(routed, added.board.names).isTaken).toBe(true);
  });

  it('never change a dilution with numbers of its own', () => {
    open(draft => {
      draft.series['s'] = {
        top: '10',
        unit: 'nM',
        dilutionFactor: '2',
        points: '4',
        replicates: '1',
      };
      paint(draft, 's');
    });
    const before = [...store().board.results].map(([id, result]) => [id, JSON.stringify(result)]);
    const wellsBefore = wells();
    addValues(...GENERAL);
    expect([...store().board.results].map(([id, result]) => [id, JSON.stringify(result)])).toEqual(
      before
    );
    expect(wells()).toEqual(wellsBefore);
    expect(wellsBefore).toEqual(['10 nM', '5 nM', '2.5 nM']);
  });

  it('show on the drug’s row as set in Assay setup, ready to type over', () => {
    open();
    addValues(...GENERAL);
    start();
    expect(cellsOf('Drug X', 'Top conc.')).toMatchObject([
      { value: '', workedValue: '300', unit: 'nM', isEditable: true },
    ]);
    expect(cellsOf('Drug X', 'Top conc.')[0].note).toContain('Assay setup');
  });

  it('are used by the dilutions that read them', () => {
    open();
    addValues(...GENERAL);
    start();
    start();
    const { protocol, board } = store();
    const id = valuesItem('Top conc.')?.id ?? '';
    expect(nameUsage(protocol, board, [id]).get(id)?.dilutionCount).toBe(2);
  });

  it('keep an MOI and a concentration apart', () => {
    const openBoth = (unit: string, general: string) => {
      open(draft => {
        draft.materials.items.push(lenti());
        draft.series['s'] = { top: '', unit, dilutionFactor: '3' };
        paint(draft, 's', 'Lenti-GFP');
      });
      addValues('Top amount 10', 'Top conc. 300 nM');
      setItem('Top amount', { unit: 'MOI' });
      if (general === 'MOI') edit(draft => removeValue(draft, valuesItem('Top conc.')?.id ?? ''));
      return wells('Lenti-GFP')[0];
    };
    expect(openBoth('MOI', 'both')).toBe('MOI 10');
    expect(openBoth('', 'both')).toBe('300 nM');
    expect(openBoth('nM', 'MOI')).toBe('');
    expect(openBoth('', 'MOI')).toBe('');
    expect(answer('Lenti-GFP transfer')).not.toBeUndefined();
  });

  it('wait for a unit when there are two kinds of top to choose from', () => {
    open(draft => {
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '2' };
      paint(draft, 's');
    });
    addValues('Top conc. 300 nM', 'Top dil. 1:100');
    expect(wells()[0]).toBe('');
    edit(draft =>
      writeValueSourceUnit(draft, { kind: 'series', seriesIds: ['s'], field: 'top' }, '1:N')
    );
    expect(wells()).toEqual(['1:100', '1:200', '1:400']);
  });
});

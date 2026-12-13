import { calculateBoard, type BoardName } from './boardCalculation';
import { formulaNameReferences } from './formulaParser';

const value = (name: string, amount: string, unit = ''): BoardName => ({
  kind: 'value',
  id: `v-${name}`,
  name,
  value: amount,
  unit,
});

const calculation = (name: string, formula: string): BoardName => ({
  kind: 'calculation',
  id: `f-${name}`,
  name,
  formula,
  unit: 'auto',
});

const answersOf = (entries: BoardName[]) => {
  const { results } = calculateBoard(entries);
  return Object.fromEntries(
    entries.flatMap(entry => {
      const result = results.get(entry.id);
      if (!result) return [];
      return [[entry.name, result.status === 'ok' ? result.output.text : result.message]];
    })
  );
};

describe('reading names in a formula', () => {
  it('reads names that start with a number or hold ×, ·, ÷ or −', () => {
    expect(
      answersOf([
        value('7-AAD vol./well', '5', 'µL'),
        value('10× PBS vol.', '100', 'µL'),
        value('2·ME A÷B − C', '2', 'µL'),
        value('Wells', '10'),
        calculation('7-AAD total', '7-AAD vol./well × Wells'),
        calculation('PBS total', '10× PBS vol. × Wells'),
        calculation('ME total', '2·ME A÷B − C × Wells'),
      ])
    ).toEqual({ '7-AAD total': '50 µL', 'PBS total': '1 mL', 'ME total': '20 µL' });
  });

  it('still reads a number typed where a name holding only that number exists', () => {
    expect(
      answersOf([
        value('2', '7'),
        value('Wells', '10'),
        calculation('Twice', '2 × Wells'),
        calculation('Two and a half', '2.5 × Wells'),
      ])
    ).toEqual({ Twice: '20', 'Two and a half': '25' });
  });

  it('reads a lone x between two things as ×, never one inside a name', () => {
    expect(
      answersOf([
        value('Total', '10'),
        value('Drug x dose', '3'),
        value('x factor', '4'),
        calculation('Twice', '2 x Total'),
        calculation('Tight', '2x (Total X 3)'),
        calculation('Named', 'Drug x dose x x factor'),
        calculation('Unknown', '2 xylene'),
      ])
    ).toEqual({
      Twice: '20',
      Tight: '60',
      Named: '12',
      Unknown: "Unexpected 'xylene'",
    });
  });

  it('reads uL as µL only outside names', () => {
    expect(
      answersOf([value('Tube 2 uL mark', '4'), calculation('Spike', '2 uL × Tube 2 uL mark')])
    ).toEqual({ Spike: '8 µL' });
  });

  it('blames only the word it does not know when a sign is missing', () => {
    const total = value('Total', '7');
    const problemOf = (formula: string) => answersOf([total, calculation('Sum', formula)])['Sum'];
    expect(problemOf('2 y Total')).toBe("Unexpected 'y'");
    expect(problemOf('Total of round up(3)')).toBe("Unexpected 'of'");
    expect(problemOf('(Total) times 3 + 1')).toBe("Unexpected 'times'");
    expect(formulaNameReferences('2 y Total', ['Total'])).toEqual([{ name: 'Total' }]);
  });

  it('keeps a name it does not know whole, even one that holds a known name', () => {
    expect(
      answersOf([value('Wells', '10'), calculation('Sum', '2 × Spare Wells 7 b + 1')])
    ).toEqual({ Sum: "'Spare Wells 7 b' isn't a value or calculation on this board" });
  });

  it('counts a use of a name that starts with a number', () => {
    expect(
      formulaNameReferences('5-FU top conc. × 4-1BB dose', ['5-FU top conc.', '4-1BB dose'])
    ).toEqual([{ name: '5-FU top conc.' }, { name: '4-1BB dose' }]);
  });
});

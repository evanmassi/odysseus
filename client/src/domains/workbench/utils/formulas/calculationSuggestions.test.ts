import { calculateBoard, type BoardName } from './boardCalculation';
import { calculationSuggestions } from './calculationSuggestions';
import { board, kindOf, material, raji, value } from './fixtures/rajiBoard';

describe('calculationSuggestions', () => {
  it('suggests the usual cell calculations once their inputs exist', () => {
    expect(calculationSuggestions(board, raji)).toEqual([
      {
        label: 'Total needed',
        name: 'Raji total needed',
        formula: 'Raji per well × Wells used × (1 + Overage)',
      },
    ]);
  });

  it('finds the per-well cells and the extra under any accepted spelling', () => {
    const spelled = calculateBoard([
      value('Raji cells/well', '10000', 'cells'),
      value('Wells used', '96'),
      value('Extra (dead vol.)', '10', '%'),
      value('Raji extra (dead vol.)', '20', '%'),
    ]);
    expect(calculationSuggestions(spelled, raji)).toEqual([
      {
        label: 'Total needed',
        name: 'Raji total needed',
        formula: 'Raji cells/well × Wells used × (1 + Raji extra (dead vol.))',
      },
    ]);
  });

  it('adds up each container’s cells for a material in wells and tubes', () => {
    const count = (name: string, counted: number): BoardName => ({
      kind: 'count',
      id: name,
      name,
      count: counted,
      kindOf: kindOf(name, ''),
    });
    const split = calculateBoard([
      count('Raji wells', 24),
      count('Raji tubes', 6),
      value('Raji cells/well', '10000', 'cells'),
      value('Raji cells/tube', '500000', 'cells'),
      value('Extra (dead vol.)', '10', '%'),
    ]);
    expect(calculationSuggestions(split, raji)).toEqual([
      {
        label: 'Total needed',
        name: 'Raji total needed',
        formula:
          '(Raji cells/well × Raji wells + Raji cells/tube × Raji tubes) × (1 + Extra (dead vol.))',
      },
    ]);
  });

  it('does not treat a per-well mass as cells', () => {
    const medium = material('Medium');
    const masses = calculateBoard([
      value('Medium per well', '2', 'µg'),
      value('Medium count', '1e6', 'cells/mL'),
      value('Medium needed', '200', 'µg'),
      value('Wells used', '96'),
    ]);
    expect(calculationSuggestions(masses, medium)).toEqual([]);
  });
});

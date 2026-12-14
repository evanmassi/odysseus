import { render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { calculateBoard } from '../../../../utils/formulas/boardCalculation';

import { WorkbenchCalculationTableRow } from './WorkbenchCalculationTableRow';
import { WorkbenchCalculationWorkedOutRow } from './WorkbenchCalculationWorkedOutRow';

import type { WorkedOutLine } from './WorkbenchCalculationWorkedOutGroup';

const SHORTFALL = 'Makes enough for 2 replicates, but the plate has 3 per point.';

const board = calculateBoard([
  { kind: 'calculation', id: 'transfer', name: 'Drug X transfer', formula: '5 µL', unit: '' },
  { kind: 'calculation', id: 'needed', name: 'Drug X needed', formula: '20 µL', unit: '' },
  { kind: 'calculation', id: 'misfit', name: 'Drug X diluent', formula: '20 µL', unit: 'cells' },
  { kind: 'calculation', id: 'dose', name: 'Drug X vol./well', formula: '20 µL', unit: 'µL' },
]);

const line = (id: string, warnings: string[] = []): WorkedOutLine => ({
  id,
  name: board.ids.get(id)?.name ?? '',
  result: board.results.get(id),
  warnings,
  isIntermediate: warnings.length > 0,
});

const renderRow = (lines: WorkedOutLine[]) =>
  render(
    <RestingTooltipProvider>
      <table>
        <tbody>
          <WorkbenchCalculationTableRow
            row={{ key: 'drug', label: 'Drug X', subject: 'Drug X', lines }}
            columnCount={1}
            isZebra={false}
            swatch={undefined}
            hasLabelColumn={false}
          />
        </tbody>
      </table>
    </RestingTooltipProvider>
  );

describe('a row of a calculation table', () => {
  it("shows an in-between line's warning without giving that line a column", () => {
    renderRow([line('transfer'), line('needed', [SHORTFALL])]);
    expect(screen.getByText(SHORTFALL)).toBeInTheDocument();
    expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['5 µL']);
  });

  it("shows ? for an answer that can't be put in its chosen unit", () => {
    renderRow([line('misfit'), line('dose')]);
    expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual([
      '?',
      '20 µL/well',
    ]);
  });
});

describe('a line of a worked-out group', () => {
  it.each([
    ['misfit', 'diluent?'],
    ['dose', 'vol./well20 µL/well'],
  ])('words the %s answer like every other place does', (id, text) => {
    render(<WorkbenchCalculationWorkedOutRow line={line(id)} shortName={name => name.slice(7)} />);
    expect(screen.getByRole('button')).toHaveTextContent(text);
  });
});

import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { seriesRowView } from '../../../../utils/dilutions/seriesNumbers';
import { calculateBoard } from '../../../../utils/formulas/boardCalculation';
import { POINTS } from '../../../../utils/terms/termList';

import { WorkbenchDilutionSeriesRow } from './WorkbenchDilutionSeriesRow';

import type { DilutionRun } from '../../../../utils/dilutions/dilutionRuns';

const board = calculateBoard([]);

function Series({
  points: savedPoints,
  isPainted = true,
}: {
  points?: string;
  isPainted?: boolean;
}) {
  const [points, setPoints] = useState(savedPoints);
  const run = {
    key: 's',
    subject: 'Drug X',
    series: { top: '300', unit: 'nM', dilutionFactor: '3', ...(points && { points }) },
    replicatesByPoint: new Map(isPainted ? [0, 1, 2, 3].map(point => [point, 3]) : []),
  } as unknown as DilutionRun;
  const view = seriesRowView(run, board);
  return (
    <RestingTooltipProvider>
      <WorkbenchDilutionSeriesRow
        view={view}
        tops={[{ key: 's', subject: 'Drug X', swatch: undefined, view, units: undefined }]}
        places={['Assay plate']}
        assaySetupTitle="Assay setup"
        onChange={(field, value) => field === 'points' && setPoints(value)}
        onTopChange={() => undefined}
        onTopUnitChange={() => undefined}
      />
      <output>{points}</output>
    </RestingTooltipProvider>
  );
}

const countedButton = () => screen.queryByRole('button', { name: '4' });
const plateCountRestoreButton = () =>
  screen.queryByRole('button', { name: /^Use the points counted/ });
const pointsBox = () => screen.getByRole('textbox', { name: POINTS.word });
const saved = () => screen.getByRole('status').textContent;
const type = (value: string) => fireEvent.change(pointsBox(), { target: { value } });

describe('a count typed over the plate', () => {
  it('clears to the plate’s count, and stays open to retype until it is left', () => {
    render(<Series points="6" />);
    fireEvent.focus(pointsBox());
    const box = pointsBox();
    type('');
    expect(pointsBox()).toBe(box);
    expect(pointsBox()).toHaveValue('');
    expect(pointsBox()).toHaveAttribute('placeholder', '4');
    type('12');
    expect(saved()).toBe('12');
    type('');
    fireEvent.blur(pointsBox());
    expect(saved()).toBe('');
    expect(countedButton()).toBeInTheDocument();
  });

  it('can be cleared the first time it is opened', () => {
    render(<Series />);
    fireEvent.click(countedButton() as HTMLElement);
    expect(pointsBox()).toHaveFocus();
    expect(pointsBox()).toHaveValue('4');
    type('');
    expect(pointsBox()).toHaveValue('');
    expect(plateCountRestoreButton()).not.toBeInTheDocument();
    type('8');
    fireEvent.blur(pointsBox());
    expect(pointsBox()).toHaveValue('8');
    expect(saved()).toBe('8');
    fireEvent.click(plateCountRestoreButton() as HTMLElement);
    expect(saved()).toBe('');
    expect(countedButton()).toBeInTheDocument();
  });

  it('goes back to the plate’s count when it is opened and left as it was', () => {
    render(<Series />);
    fireEvent.click(countedButton() as HTMLElement);
    fireEvent.blur(pointsBox());
    expect(countedButton()).toBeInTheDocument();
    expect(saved()).toBe('');
  });

  it('keeps and marks text that is not a count', () => {
    render(<Series />);
    fireEvent.click(countedButton() as HTMLElement);
    type('2.5');
    fireEvent.blur(pointsBox());
    expect(pointsBox()).toHaveValue('2.5');
    expect(pointsBox()).toHaveAttribute('aria-invalid', 'true');
  });
});

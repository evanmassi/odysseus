import { render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { calculateBoard } from '../../../../utils/formulas/boardCalculation';
import { wordsForTypes } from '../../../../utils/plateMap/labwareCatalog';
import { seriesFormFor, type SeriesForm } from '../../../../utils/plateMap/seriesEdits';

import { WorkbenchWellSeriesForm } from './WorkbenchWellSeriesForm';

const board = calculateBoard([
  { kind: 'value', id: 'v1', name: 'First dose', value: '100', unit: '1:N' },
  { kind: 'value', id: 'v2', name: 'First conc.', value: '10', unit: 'µM' },
  { kind: 'calculation', id: 'c1', name: 'Drug mass/well', formula: '50 ng × 2', unit: 'ng' },
]);

function openForm(typed: Pick<SeriesForm, 'top' | 'unit'>) {
  render(
    <RestingTooltipProvider>
      <WorkbenchWellSeriesForm
        form={seriesFormFor('drug', undefined, undefined, 'right', {
          amount: typed.top,
          unit: typed.unit,
        })}
        isUnnamed={false}
        preview={{ kind: 'hint', text: '' }}
        board={board}
        firstFieldRef={null}
        onChange={() => undefined}
        onDone={() => undefined}
        onRemove={undefined}
        words={wordsForTypes(['96'])}
        existing={[]}
        onPickExisting={() => undefined}
        fit={undefined}
        onFitChoice={() => undefined}
      />
    </RestingTooltipProvider>
  );
  return screen.getAllByRole('textbox')[0];
}

describe('the top of a dilution set up in the well editor', () => {
  it('is Top conc. while nothing is typed', () => {
    expect(openForm({ top: '', unit: '' })).toHaveAccessibleName('Top conc.');
  });

  it('is named after its unit', () => {
    expect(openForm({ top: '100', unit: '1:N' })).toHaveAccessibleName('Top dil.');
  });

  it('is named after the unit of the value it names', () => {
    expect(openForm({ top: 'First dose', unit: '' })).toHaveAccessibleName('Top dil.');
  });

  it('is named after the unit of the concentration it names', () => {
    expect(openForm({ top: 'First conc.', unit: '' })).toHaveAccessibleName('Top conc.');
  });

  it('shows a per-well calculation it names per well', () => {
    expect(openForm({ top: 'Drug mass/well', unit: '' })).toHaveAccessibleName('Top amount');
    expect(screen.getByText('100 ng/well')).toBeInTheDocument();
  });
});

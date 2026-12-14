import { fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { MOLECULAR_WEIGHT, STOCK_CONCENTRATION } from '../../../../utils/terms/termList';

import { WorkbenchDilutionSeriesSection } from './WorkbenchDilutionSeriesSection';

import type { DilutionPrep, SharedPrepField } from '../../../../utils/dilutions/dilutionPrep';
import type { StockReading } from '../../../../utils/dilutions/dilutionStock';

const sharedField = (key: SharedPrepField['key']): SharedPrepField => ({
  key,
  inherited: '',
  value: '',
  unit: 'µL',
  edit: { kind: 'new', name: key, unit: 'µL' },
});

const asking = (stock: Extract<StockReading, { kind: 'ask' }>): DilutionPrep => ({
  kind: 'ready',
  roundTo: { own: '', inherited: '5' },
  shared: { volumePerWell: sharedField('volumePerWell'), extra: sharedField('extra') },
  summary: '',
  isCellsPerWell: false,
  strength: '4×',
  finalLabel: 'Final conc.',
  workingLabel: 'Working conc. (4×)',
  points: [],
  platePoints: undefined,
  isUneven: false,
  transferText: '',
  stockText: undefined,
  stockShown: undefined,
  stock,
  notes: [],
  warnings: [],
});

const section = (prep: DilutionPrep) => (
  <RestingTooltipProvider>
    <WorkbenchDilutionSeriesSection
      id="s"
      subject="Drug X"
      places={[]}
      color={undefined}
      swatch={{ color: '#000', kind: 'band' }}
      prep={prep}
      diluentField={null}
      onSharedChange={() => undefined}
      onRoundToChange={() => undefined}
      onStockSave={() => undefined}
      seriesRow={{
        topWord: 'Top conc.',
        top: '300',
        inheritedTop: '',
        isTopUnreadable: false,
        unit: 'nM',
        dilutionFactor: '3',
        inheritedDilutionFactor: '',
        counts: {
          points: { value: '4', inherited: '', counted: undefined, isUnreadable: false },
          replicates: { value: '3', inherited: '', counted: undefined, isUnreadable: false },
        },
      }}
      topUnits={undefined}
      plateNames={[]}
      assaySetupTitle="Assay setup"
      isPainted={false}
      onSeriesChange={() => undefined}
      onTopUnitChange={() => undefined}
      onRemove={() => undefined}
      onPutOnPlate={undefined}
    />
  </RestingTooltipProvider>
);

describe('the stock prompt on a dilution', () => {
  it('starts the molecular weight prompt empty, in a weight unit, after the stock is saved', () => {
    const { rerender } = render(
      section(asking({ kind: 'ask', need: 'stock', unit: 'nM', issue: 'No stock yet.' }))
    );
    fireEvent.change(screen.getByRole('textbox', { name: STOCK_CONCENTRATION.word }), {
      target: { value: '10' },
    });
    rerender(section(asking({ kind: 'ask', need: 'weight', unit: 'kDa', issue: 'Needs an MW.' })));
    expect(screen.getByRole('textbox', { name: MOLECULAR_WEIGHT.word })).toHaveValue('');
    expect(
      screen.getByRole('combobox', { name: `${MOLECULAR_WEIGHT.word}, unit` })
    ).toHaveTextContent('kDa');
  });
});

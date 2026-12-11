import { fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useFollowedNames } from '../../../../hooks/useFollowedNames';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { nameKey } from '../../../../utils/formulas/boardCalculation';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchCalculationWorkingChain } from './WorkbenchCalculationWorkingChain';

function Working({ name }: { name: string }) {
  const { followed, toggleFollowed } = useFollowedNames();
  const result = useWorkbenchStore(state => {
    const entry = state.board.names.get(nameKey(name));
    return entry && state.board.results.get(entry.id);
  });
  return (
    <WorkbenchCalculationWorkingChain
      name={name}
      result={result}
      shortName={full => full}
      followed={followed}
      onFollow={toggleFollowed}
    />
  );
}

const renderWorking = (name: string) =>
  render(
    <RestingTooltipProvider>
      <Working name={name} />
    </RestingTooltipProvider>
  );

const savedValue = () => {
  const [item] = useWorkbenchStore.getState().protocol.values.items;
  return 'name' in item ? item.value : undefined;
};

beforeEach(() => {
  useWorkbenchStore.getState().openProtocol(
    produce(blankProtocol(), draft => {
      draft.values.items.push({ id: 'total', name: 'Total well vol.', value: '80', unit: 'µL' });
      draft.calculations.items.push(
        { id: 'half', name: 'Half well', formula: 'Total well vol. / 2', unit: 'µL' },
        { id: 'quarter', name: 'Quarter well', formula: 'Half well / 2', unit: 'µL' },
        {
          id: 'third',
          name: 'Third well',
          formula: 'round up(Total well vol. / 3, 5 µL)',
          unit: 'µL',
        },
        {
          id: 'batch',
          name: 'Batch volume',
          formula: 'round up(Total well vol. × 5, 0.1 mL)',
          unit: 'mL',
        },
        {
          id: 'dose',
          name: 'Dose per well',
          formula: 'round(Total well vol. / 2, 5 µL)',
          unit: 'µL',
        }
      );
    }),
    'test.json'
  );
});

describe('a working', () => {
  it('reads name = formula in words = numbers = answer', () => {
    renderWorking('Half well');
    expect(screen.getByText('Total well vol.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '80 µL' })).toBeInTheDocument();
    expect(screen.getByText('40 µL')).toBeInTheDocument();
  });

  it('opens a typed number for editing in place and saves it to its one home', () => {
    renderWorking('Half well');
    fireEvent.click(screen.getByRole('button', { name: '80 µL' }));
    const field = screen.getByDisplayValue('80');
    fireEvent.change(field, { target: { value: '90' } });
    expect(savedValue()).toBe('90');
  });

  it('follows a worked-out number to its own working underneath, and closes it again', () => {
    renderWorking('Quarter well');
    const halfWell = screen.getByRole('button', { name: '40 µL' });
    expect(screen.queryByRole('button', { name: '80 µL' })).toBeNull();
    fireEvent.click(halfWell);
    expect(halfWell).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: '80 µL' })).toBeInTheDocument();
    fireEvent.click(halfWell);
    expect(screen.queryByRole('button', { name: '80 µL' })).toBeNull();
    expect(savedValue()).toBe('80');
  });

  it('reads a rounding as the number before it, then what it rounds to', () => {
    renderWorking('Third well');
    expect(screen.getByText('26.7 µL')).toBeInTheDocument();
    expect(screen.getByText('30 µL')).toBeInTheDocument();
    expect(screen.getByText(/rounded up to the nearest/)).toBeInTheDocument();
  });

  it('shows no number before a rounding that changed nothing, in another unit', () => {
    renderWorking('Batch volume');
    expect(screen.getByText('0.4 mL')).toBeInTheDocument();
    expect(screen.queryByText('→')).toBeNull();
  });

  it('shows no number before a rounding that changed nothing, per well', () => {
    renderWorking('Dose per well');
    expect(screen.getByText('40 µL/well')).toBeInTheDocument();
    expect(screen.queryByText('→')).toBeNull();
  });
});

describe('a working whose number shares its name with another', () => {
  beforeEach(() => {
    useWorkbenchStore.getState().openProtocol(
      produce(blankProtocol(), draft => {
        draft.materials.items.push({
          id: 'm1',
          group: 'chem',
          type: 'Drug or inhibitor',
          name: 'Drug',
          shownFields: ['stock-concentration'],
          values: { 'stock-concentration': '10' },
          units: { 'stock-concentration': 'mM' },
          customFields: [],
          fieldLabels: {},
          isSetAside: false,
          recipe: [],
        });
        draft.values.items.push({ id: 'v1', name: 'Drug stock conc.', value: '5', unit: 'mM' });
        draft.calculations.items.push({
          id: 'double',
          name: 'Double dose',
          formula: '{Drug stock conc.|v1} × 2',
          unit: 'auto',
        });
      }),
      'test.json'
    );
  });

  it('edits the number it shows, not the one that holds the name', () => {
    renderWorking('Double dose');
    fireEvent.click(screen.getByRole('button', { name: '5 mM' }));
    fireEvent.change(screen.getByDisplayValue('5'), { target: { value: '6' } });
    expect(savedValue()).toBe('6');
  });
});

describe('a working that uses a calculation with no name yet', () => {
  beforeEach(() => {
    useWorkbenchStore.getState().openProtocol(
      produce(blankProtocol(), draft => {
        draft.values.items.push({ id: 'total', name: 'Total well vol.', value: '80', unit: 'µL' });
        draft.calculations.items.push(
          { id: 'fourth', name: '', formula: 'Total well vol. / 4', unit: 'µL' },
          { id: 'eighth', name: 'Eighth well', formula: '{Fourth|fourth} / 2', unit: 'µL' }
        );
      }),
      'test.json'
    );
  });

  it('follows it to its own working', () => {
    renderWorking('Eighth well');
    fireEvent.click(screen.getByRole('button', { name: '20 µL' }));
    expect(screen.getByRole('button', { name: '80 µL' })).toBeInTheDocument();
  });
});

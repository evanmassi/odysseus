import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { MIXED_LABWARE_WORDS } from '../../../../utils/plateMap/labwareCatalog';

import { WorkbenchPlateStainLegend } from './WorkbenchPlateStainLegend';

const onRecolor = vi.fn();

const swatch = () => screen.getByRole('button', { name: 'Change the color of Full stain' });
const colors = () => screen.queryByRole('group', { name: 'Pick a color' });

function openColors() {
  render(
    <RestingTooltipProvider>
      <WorkbenchPlateStainLegend
        stains={[{ id: 'full', name: 'Full stain', color: '#d97a7a' }]}
        counts={new Map()}
        hasSelection={false}
        words={MIXED_LABWARE_WORDS}
        onPick={() => undefined}
        onFillUnassigned={() => undefined}
        onRecolor={onRecolor}
      />
    </RestingTooltipProvider>
  );
  fireEvent.click(swatch());
  const color = within(colors()!).getByRole('button', { name: 'Use #6fa8e8' });
  act(() => color.focus());
  return color;
}

describe('the colors opened from a stain’s swatch', () => {
  beforeEach(() => onRecolor.mockClear());

  it('close on Escape and go back to the swatch, changing nothing', () => {
    fireEvent.keyDown(openColors(), { key: 'Escape' });
    expect(colors()).toBeNull();
    expect(swatch()).toHaveFocus();
    expect(onRecolor).not.toHaveBeenCalled();
  });

  it('go back to the swatch once one is chosen', () => {
    fireEvent.click(openColors());
    expect(onRecolor).toHaveBeenCalledWith('full', '#6fa8e8');
    expect(colors()).toBeNull();
    expect(swatch()).toHaveFocus();
  });
});

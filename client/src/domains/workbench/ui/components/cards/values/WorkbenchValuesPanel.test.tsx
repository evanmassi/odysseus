import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { showPlateMap } from '../../../../utils/cards/createCard';
import { listsAnswered, lookUpListed } from '../../../../utils/materials/fixtures/listedNames';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';
import cytotox from '../../../../utils/protocolFile/fixtures/cytotox.json';
import { readProtocolFile } from '../../../../utils/protocolFile/protocolFile';

import { WorkbenchValuesPanel } from './WorkbenchValuesPanel';

vi.mock('../../../../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../../../../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

const { getState } = useWorkbenchStore;

const drugIn = (amount: string) => ({ l: { valueId: 'd', amount, unit: 'µM' } });

function openPlateWithDrug() {
  const protocol = blankProtocol();
  const plateMap = {
    ...newPlateMap(),
    plates: [{ id: 'p1', labware: '96' as const, name: '' }],
    lines: [{ id: 'l', name: '', role: 'auto' as const, values: [{ id: 'd', text: 'Drug' }] }],
    samples: { 'p1:A1': drugIn('5'), 'p1:A2': drugIn('5') },
  };
  protocol.plateMaps.push(plateMap);
  protocol.materials.items.push({
    id: 'm1',
    group: 'chem',
    type: 'Drug or inhibitor',
    name: 'Drug',
    shownFields: [],
    values: {},
    units: {},
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  });
  const placement = { page: protocol.pages[0].id, x: 0, y: 30, w: 6, h: 6 };
  showPlateMap(protocol, plateMap.id, placement, 'assay');
  getState().openProtocol(protocol, 'plate.json');
}

const showValues = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RestingTooltipProvider>
        <WorkbenchValuesPanel />
      </RestingTooltipProvider>
    </QueryClientProvider>
  );

const amountBox = () => screen.getByRole('textbox', { name: 'Amount' });

function clearToRetype(shown: string) {
  fireEvent.click(screen.getByRole('button', { name: shown }));
  fireEvent.change(amountBox(), { target: { value: '' } });
  expect(amountBox()).toHaveFocus();
}

const wellAmounts = () =>
  Object.values(getState().protocol.plateMaps[0].samples).map(lines => lines['l']?.amount);

describe('a plate amount edited in Values', () => {
  beforeEach(openPlateWithDrug);

  it('stays open while it is cleared to retype, and writes the wells once it is left', async () => {
    showValues();
    clearToRetype('5 µM');
    fireEvent.change(amountBox(), { target: { value: '10' } });
    expect(wellAmounts()).toEqual(['5', '5']);
    fireEvent.blur(amountBox());
    await waitFor(() => expect(wellAmounts()).toEqual(['10', '10']));
    expect(screen.queryByRole('textbox', { name: 'Amount' })).not.toBeInTheDocument();
  });

  it('writes the wells on Enter', () => {
    showValues();
    fireEvent.click(screen.getByRole('button', { name: '5 µM' }));
    fireEvent.change(amountBox(), { target: { value: '20' } });
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(wellAmounts()).toEqual(['20', '20']);
  });

  it('writes the wells when the card goes away mid-edit', () => {
    const { unmount } = showValues();
    fireEvent.click(screen.getByRole('button', { name: '5 µM' }));
    fireEvent.change(amountBox(), { target: { value: '7' } });
    unmount();
    expect(wellAmounts()).toEqual(['7', '7']);
  });
});

describe('a dilution series edited in Values', () => {
  const series = () => getState().protocol.series['c61a7yx'];

  beforeEach(() =>
    getState().openProtocol(readProtocolFile(JSON.stringify(cytotox)), 'cytotox.json')
  );

  it('keeps the top open while it is cleared to retype', () => {
    showValues();
    clearToRetype('10 µM');
    fireEvent.change(amountBox(), { target: { value: '30' } });
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(series()).toMatchObject({ top: '30' });
  });

  it('keeps the dil. factor open while it is cleared to retype', () => {
    showValues();
    clearToRetype('1:3');
    fireEvent.change(amountBox(), { target: { value: '4' } });
    fireEvent.keyDown(amountBox(), { key: 'Enter' });
    expect(series()).toMatchObject({ dilutionFactor: '4' });
  });

  it('writes the top on Tab and moves on to the dil. factor', () => {
    showValues();
    fireEvent.click(screen.getByRole('button', { name: '10 µM' }));
    fireEvent.change(amountBox(), { target: { value: '30' } });
    fireEvent.keyDown(amountBox(), { key: 'Tab' });
    expect(series()).toMatchObject({ top: '30' });
    expect(amountBox()).toHaveValue('3');
  });
});

describe('a value read from the steps', () => {
  beforeEach(() => {
    lookUpListed.mockClear();
  });
  it('adds its material the way the lists say', async () => {
    getState().openProtocol(blankProtocol(), 'steps.json');
    showValues();
    act(() =>
      getState().updateProtocol(draft => {
        draft.pages[0].steps = [
          {
            id: 's1',
            kind: 'step',
            level: 1,
            text: 'Add 50 µL of Ectoine per well.',
            isMeanwhile: false,
          },
        ];
      })
    );
    await listsAnswered('ectoine');
    const row = screen.getByText('Ectoine vol./well').closest('tr');
    if (!row) throw new Error('no reading row');
    fireEvent.click(within(row).getByRole('button', { name: 'Add' }));
    const ectoine = getState().protocol.materials.items.find(item => item.name === 'Ectoine');
    expect([ectoine?.group, ectoine?.type]).toEqual(['chem', 'Chemical']);
  });
});

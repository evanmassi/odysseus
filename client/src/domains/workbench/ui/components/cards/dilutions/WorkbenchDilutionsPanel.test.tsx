import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { firstCardOrNew } from '../../../../utils/cards/createCard';
import { listsAnswered, lookUpListed } from '../../../../utils/materials/fixtures/listedNames';
import { materialFromGuess } from '../../../../utils/materials/materialItems';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/materialMemory';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';
import { TOP_AMOUNT, TOP_CONCENTRATION, TOP_DILUTION } from '../../../../utils/terms/termList';

import { WorkbenchDilutionsPanel } from './WorkbenchDilutionsPanel';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

vi.mock('../../../../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../../../../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

const materialNamed = (id: string, name: string) => {
  const item = materialFromGuess(
    { group: 'chem', type: 'Drug or inhibitor', name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  item.id = id;
  return item;
};

function openDilutions(fill: (draft: Protocol) => void = () => undefined) {
  const protocol = produce(blankProtocol(), draft => {
    fill(draft);
    firstCardOrNew(draft, 'dilutions', draft.pages[0].id);
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'dilutions.json');
  const card = protocol.cards.find(candidate => candidate.type === 'dilutions');
  if (card?.type !== 'dilutions') throw new Error('no Dilutions card');
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RestingTooltipProvider>
        <WorkbenchDilutionsPanel card={card} />
      </RestingTooltipProvider>
    </QueryClientProvider>
  );
}

describe('starting a dilution with a new material', () => {
  beforeEach(() => {
    lookUpListed.mockClear();
  });

  it('files a name only the lists know the way they say, once they answer', async () => {
    openDilutions();
    fireEvent.click(screen.getByRole('button', { name: 'Add dilution' }));
    const typing = screen.getByRole('textbox', { name: 'Add dilution, new to Materials' });
    fireEvent.change(typing, { target: { value: 'NCI-H1975' } });
    await listsAnswered('ncih1975');
    fireEvent.keyDown(typing, { key: 'Enter' });
    const [created] = useWorkbenchStore.getState().protocol.materials.items;
    expect([created?.name, created?.group, created?.type]).toEqual([
      'NCI-H1975',
      'bio',
      'Cell line',
    ]);
  });
});

describe('starting a dilution with a material that is set aside', () => {
  beforeEach(() => useMaterialMemoryStore.setState({ memory: EMPTY_LAB_MEMORY }));

  const typeSetAside = (fill: (item: MaterialItem) => void, typed: string) => {
    openDilutions(draft => {
      const item = materialNamed('m', 'Drug X');
      item.isSetAside = true;
      fill(item);
      draft.materials.items.push(item);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add dilution' }));
    const typing = screen.getByRole('textbox', { name: 'Add dilution, new to Materials' });
    fireEvent.change(typing, { target: { value: typed } });
    fireEvent.keyDown(typing, { key: 'Enter' });
    return useWorkbenchStore.getState().protocol;
  };

  it('brings it back instead of adding another, with the stock that was typed', () => {
    const { materials, series } = typeSetAside(() => undefined, 'Drug X 1 mM');
    expect(materials.items).toMatchObject([
      {
        id: 'm',
        isSetAside: false,
        values: { 'stock-concentration': '1' },
        units: { 'stock-concentration': 'mM' },
      },
    ]);
    expect(Object.values(series)).toMatchObject([{ materialId: 'm' }]);
  });

  it('keeps the stock it already had', () => {
    const { materials } = typeSetAside(item => {
      item.values['stock-concentration'] = '10';
      item.units['stock-concentration'] = 'µM';
    }, 'Drug X 1 mM');
    expect(materials.items).toMatchObject([
      {
        id: 'm',
        isSetAside: false,
        values: { 'stock-concentration': '10' },
        units: { 'stock-concentration': 'µM' },
      },
    ]);
  });
});

describe('a dilution’s top', () => {
  const openWithTop = (top: string, unit = 'µM', valueUnit = 'µM') =>
    openDilutions(draft => {
      draft.materials.items.push(materialNamed('m', 'Drug'));
      draft.values.items.push({ id: 'v', name: 'Top dose', value: '10', unit: valueUnit });
      draft.series['s'] = { top, unit, dilutionFactor: '3', materialId: 'm' };
    });

  const topField = () => screen.getByRole('textbox', { name: TOP_CONCENTRATION.word });

  it('is fine when it names a value, and marked when nothing can read it', () => {
    openWithTop('{Top dose|v}');
    expect(topField()).toHaveValue('Top dose');
    expect(topField()).not.toHaveAttribute('aria-invalid', 'true');
    cleanup();
    openWithTop('Top dos');
    expect(topField()).toHaveAttribute('aria-invalid', 'true');
  });

  it('is named after its unit, the unit of the value it names, or Top conc. while empty', () => {
    const label = (top: string, unit: string, valueUnit?: string) => {
      openWithTop(top, unit, valueUnit);
      const [found] = [TOP_CONCENTRATION, TOP_DILUTION, TOP_AMOUNT].filter(term =>
        screen.queryByRole('textbox', { name: term.word })
      );
      cleanup();
      return found.word;
    };
    expect(label('', '')).toBe('Top conc.');
    expect(label('100', '1:N')).toBe('Top dil.');
    expect(label('{Top dose|v}', '', '1:N')).toBe('Top dil.');
    expect(label('{Top dose|v}', '', 'cells')).toBe('Top amount');
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { firstCardOrNew } from '../../../../utils/cards/createCard';
import { listsAnswered, lookUpListed } from '../../../../utils/materials/fixtures/listedNames';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchDilutionsPanel } from './WorkbenchDilutionsPanel';

vi.mock('../../../../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../../../../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

function openDilutions() {
  const protocol = produce(blankProtocol(), draft => {
    firstCardOrNew(draft, 'dilutions');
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

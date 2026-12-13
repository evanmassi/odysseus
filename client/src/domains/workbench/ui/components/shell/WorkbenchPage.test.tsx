import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { produce } from 'immer';

import { useAuthStore } from '@domains/authentication';
import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { firstCardOrNew } from '../../../utils/cards/createCard';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';
import { writeProtocolFile } from '../../../utils/protocolFile/protocolFile';

import { WorkbenchPage } from './WorkbenchPage';

import type { PublicUserData } from '@odysseus/shared-schemas';

const ana: PublicUserData = {
  id: 'ana',
  username: 'ana',
  role: 'user',
  createdAt: new Date(0),
  lastActivity: new Date(0),
  status: 'approved',
  isDemo: false,
};

const protocol = produce(blankProtocol(), draft => {
  draft.calculations.items.push({ id: 'c1', name: 'Total', formula: '2', unit: 'auto' });
  firstCardOrNew(draft, 'calculations', draft.pages[0].id);
});

const openFile = async (container: HTMLElement) => {
  const [upload] = container.querySelectorAll('input[type="file"]');
  const text = writeProtocolFile(protocol);
  const { revision } = useWorkbenchStore.getState();
  fireEvent.change(upload, {
    target: { files: [{ name: 'Total.json', text: () => Promise.resolve(text) }] },
  });
  await waitFor(() => expect(useWorkbenchStore.getState().revision).not.toBe(revision));
};

describe('opening a file again', () => {
  it('closes a calculation editor left open on the last one', async () => {
    useAuthStore.setState({ user: ana, isAuthenticated: true });
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RestingTooltipProvider>
          <WorkbenchPage />
        </RestingTooltipProvider>
      </QueryClientProvider>
    );
    await screen.findAllByRole('button', { name: /open/i });
    await openFile(container);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Total' }));
    expect(screen.getByRole('dialog', { name: 'Edit Total' })).toBeInTheDocument();
    await openFile(container);
    expect(screen.getByRole('button', { name: 'Edit Total' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Edit Total' })).not.toBeInTheDocument();
  });
});

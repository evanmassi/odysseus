import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import '@app/bootstrap/AppBootstrapService';
import { useAuthStore } from '@domains/authentication';

import { closeBrowser, openBrowserTab } from '../../../services/fixtures/browserTabs';
import { ProtocolFileService } from '../../../services/ProtocolFileService';
import { RecoveryCopyService } from '../../../services/RecoveryCopyService';
import { useMaterialMemoryStore } from '../../../stores/materialMemoryStore';
import { useWorkbenchAccountStore } from '../../../stores/workbenchAccountStore';
import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { readLabMemoryFile } from '../../../utils/materials/labMemoryFile';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';
import {
  readProtocolFile,
  writeCompactProtocolFile,
} from '../../../utils/protocolFile/protocolFile';

import { WorkbenchClearComputerButton } from './WorkbenchClearComputerButton';

import type { PublicUserData } from '@odysseus/shared-schemas';

vi.mock('@domains/authentication/services/AuthService', () => ({
  authService: { logout: () => Promise.resolve() },
  isPasswordChangeRequired: () => false,
}));

// PITFALL: BroadcastChannel reaches every test worker, so no other test file may use these accounts.
const CLEO = 'cleo';
const DAN = 'dan';

const LONGER_THAN_ANY_DELAY_MS = 350;

const settle = () =>
  act(() => new Promise(resolve => setTimeout(resolve, LONGER_THAN_ANY_DELAY_MS)));

const userOf = (id: string): PublicUserData => ({
  id,
  username: id,
  role: 'user',
  createdAt: new Date(0),
  lastActivity: new Date(0),
  status: 'approved',
  isDemo: false,
});

const { openAccount, leaveAccount } = useWorkbenchAccountStore.getState();

const retitle = (title: string) =>
  useWorkbenchStore.getState().updateProtocol(draft => {
    draft.title = title;
  });

const rememberHeLa = () =>
  useMaterialMemoryStore.getState().rememberKind('HeLa', 'bio', 'Cell line');

async function workAs(userId: string, work: () => void) {
  useAuthStore.setState({ user: userOf(userId), isAuthenticated: true });
  await openAccount(userId);
  work();
  await settle();
}

function keepOpenInAnotherTab(title: string, isSaved = false) {
  const slot = `odysseus-workbench-recovery:${CLEO}:${title}`;
  RecoveryCopyService.save(slot, {
    fileText: writeCompactProtocolFile({ ...blankProtocol(), title }),
    fileName: '',
    downloadName: `${title}.json`,
    isDirty: !isSaved,
    savedAt: 0,
  });
  void navigator.locks.request(slot, { ifAvailable: true }, () => new Promise(() => undefined));
}

const savedKeys = () =>
  Object.keys(localStorage)
    .filter(key => key.startsWith('odysseus-workbench'))
    .map(key => key.split(':').slice(0, 2).join(':'))
    .sort();

const clickButton = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => void openBrowserTab());

afterEach(async () => {
  useAuthStore.setState({ user: null, isAuthenticated: false });
  await settle();
  closeBrowser();
});

describe('clearing this computer', () => {
  it('isn’t offered while this account has nothing saved here', async () => {
    await workAs(DAN, () => retitle('Dan’s plate'));
    await leaveAccount(DAN);
    useAuthStore.setState({ user: userOf(CLEO), isAuthenticated: true });
    render(<WorkbenchClearComputerButton />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers to save only what there is', async () => {
    await workAs(CLEO, rememberHeLa);
    render(<WorkbenchClearComputerButton />);
    clickButton('Clear this computer');
    expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual([
      'Clear this computer',
      '',
      'Lab memory',
      'Cancel',
      'Remove and log out',
    ]);
  });

  it('saves every tab’s unsaved protocol, and the lab memory', async () => {
    const download = vi.spyOn(ProtocolFileService, 'download').mockImplementation(() => undefined);
    keepOpenInAnotherTab('Other tab');
    keepOpenInAnotherTab('Already in a file', true);
    await workAs(CLEO, () => {
      retitle('This tab');
      rememberHeLa();
    });
    render(<WorkbenchClearComputerButton />);
    clickButton('Clear this computer');
    clickButton('Protocol');
    expect(download.mock.calls.map(([name, text]) => [name, readProtocolFile(text).title])).toEqual(
      [
        ['ThisTab.json', 'This tab'],
        ['Other tab.json', 'Other tab'],
      ]
    );
    clickButton('Lab memory');
    await waitFor(() => expect(download).toHaveBeenCalledTimes(3));
    const [name, text] = download.mock.calls[2];
    download.mockRestore();
    expect(name).toMatch(/^lab-memory-.*\.json$/);
    expect(Object.keys(readLabMemoryFile(text).knownTypes)).toEqual(['hela']);
  });

  it('removes everything of this account’s, nobody else’s, and logs out without writing any of it back', async () => {
    await workAs(DAN, () => {
      retitle('Dan’s plate');
      rememberHeLa();
    });
    keepOpenInAnotherTab('Other tab');
    await workAs(CLEO, () => {
      retitle('This tab');
      rememberHeLa();
    });
    render(<WorkbenchClearComputerButton />);
    act(() => retitle('Edited a moment ago'));
    clickButton('Clear this computer');
    clickButton('Remove and log out');
    await waitFor(() => expect(useAuthStore.getState().user).toBeNull());
    await settle();
    expect(savedKeys()).toEqual([
      `odysseus-workbench-lab-memory:${DAN}`,
      `odysseus-workbench-recovery:${DAN}`,
    ]);
    expect(useWorkbenchStore.getState().protocol.title).toBe('Untitled protocol');
  });

  it('is followed by this account’s other open tabs, which write nothing back', async () => {
    await workAs(CLEO, () => retitle('In the other tab'));
    act(() => {
      retitle('Edited a moment ago');
      rememberHeLa();
    });
    new BroadcastChannel('odysseus-workbench-cleared').postMessage(CLEO);
    await settle();
    await act(() => useAuthStore.getState().logout());
    await settle();
    expect(savedKeys()).toEqual([]);
    expect(useWorkbenchStore.getState().protocol.title).toBe('Untitled protocol');
  });
});

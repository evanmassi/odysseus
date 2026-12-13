import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

import '@app/bootstrap/AppBootstrapService';
import { sessionManager, useAuthStore } from '@domains/authentication';
import { notifications } from '@shared/utils/notifications';

import { useProtocolFileActions } from '../hooks/useProtocolFileActions';
import { useTypedText } from '../hooks/useTypedText';
import { useWorkbenchAccount } from '../hooks/useWorkbenchAccount';
import { closeBrowser, openBrowserTab } from '../services/fixtures/browserTabs';
import { RecoveryCopyService } from '../services/RecoveryCopyService';
import { EMPTY_LAB_MEMORY } from '../utils/materials/materialMemory';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';
import { readProtocolFile } from '../utils/protocolFile/protocolFile';

import { useFluorAddStore } from './fluorAddStore';
import { useMaterialMemoryStore } from './materialMemoryStore';
import { useWorkbenchAccountStore } from './workbenchAccountStore';
import { selectIsDirty, useWorkbenchStore } from './workbenchStore';

import type { PublicUserData } from '@odysseus/shared-schemas';

vi.mock('@domains/authentication/services/AuthService', () => ({
  authService: { logout: () => Promise.resolve() },
  isPasswordChangeRequired: () => false,
}));

const BLANK = blankProtocol().title;
const LONGER_THAN_ANY_DELAY_MS = 350;

const { getState } = useWorkbenchStore;

const settle = () =>
  act(() => new Promise(resolve => setTimeout(resolve, LONGER_THAN_ANY_DELAY_MS)));

const untilOpenFor = (userId: string | undefined) =>
  waitFor(() => {
    const account = useWorkbenchAccountStore.getState();
    expect([account.userId, !!account.recoverySlot]).toEqual([userId, !!userId]);
  });

const userOf = (id: string): PublicUserData => ({
  id,
  username: id,
  role: 'user',
  createdAt: new Date(0),
  lastActivity: new Date(0),
  status: 'approved',
  isDemo: false,
});

async function signIn(id: string) {
  act(() =>
    useAuthStore.setState({
      user: userOf(id),
      isAuthenticated: true,
      sessionStatus: 'authenticated',
    })
  );
  await untilOpenFor(id);
}

const logOut = () => act(() => useAuthStore.getState().logout());

const retitle = (title: string) =>
  act(() =>
    getState().updateProtocol(draft => {
      draft.title = title;
    })
  );

const rememberHeLa = () =>
  act(() => useMaterialMemoryStore.getState().rememberKind('HeLa', 'bio', 'Cell line'));

const remembered = () => Object.keys(useMaterialMemoryStore.getState().memory.knownTypes);

const savedTitles = (userId: string) =>
  RecoveryCopyService.copies(userId).map(copy => readProtocolFile(copy.fileText).title);

function TitleBox() {
  const { typed, type } = useTypedText(retitle);
  return (
    <input
      aria-label="Title"
      value={typed ?? ''}
      onChange={event => type(event.currentTarget.value)}
    />
  );
}

function OpenWorkbench() {
  useProtocolFileActions(() => Promise.resolve(true));
  return <TitleBox />;
}

function Page() {
  return useWorkbenchAccount() ? <OpenWorkbench /> : null;
}

function App() {
  return useAuthStore(state => state.isAuthenticated) ? <Page /> : null;
}

beforeEach(() => {
  openBrowserTab();
  render(<App />);
});

afterEach(async () => {
  await logOut();
  await untilOpenFor(undefined);
  cleanup();
  closeBrowser();
});

describe('one browser tab, two accounts', () => {
  it('shows the next account only its own protocol and lab memory, and gives yours back', async () => {
    await signIn('ana');
    retitle('Ana’s undisclosed drug');
    rememberHeLa();
    await logOut();
    await signIn('ben');
    expect([getState().protocol.title, remembered()]).toEqual([BLANK, []]);
    retitle('Ben’s plate');
    await logOut();
    await signIn('ana');
    expect([getState().protocol.title, remembered()]).toEqual(['Ana’s undisclosed drug', ['hela']]);
    await logOut();
    await signIn('ben');
    expect([getState().protocol.title, remembered()]).toEqual(['Ben’s plate', []]);
  });

  it.each([
    ['logging out', () => useAuthStore.getState().logout()],
    ['the session expiring', async () => sessionManager.clearSession('token_expired')],
    ['the idle timeout', async () => sessionManager.clearSession('idle_timeout')],
  ])('lets everything go on %s, and keeps the saved copy as it was', async (_way, leave) => {
    await signIn('ana');
    retitle('Saved before');
    await settle();
    retitle('Edited a moment ago');
    rememberHeLa();
    act(() => useFluorAddStore.getState().askToAdd('Undisclosed dye', () => undefined));
    await act(leave);
    await settle();
    const { protocol, past, future } = getState();
    expect({
      title: protocol.title,
      past,
      future,
      memory: useMaterialMemoryStore.getState().memory,
      askedFluor: useFluorAddStore.getState().request,
    }).toEqual({
      title: BLANK,
      past: [],
      future: [],
      memory: EMPTY_LAB_MEMORY,
      askedFluor: undefined,
    });
    expect(savedTitles('ana')).toEqual(['Edited a moment ago']);
    await signIn('ana');
    expect([getState().protocol.title, selectIsDirty(getState()), remembered()]).toEqual([
      'Edited a moment ago',
      true,
      ['hela'],
    ]);
  });

  it('lets go when someone else’s login replaces yours', async () => {
    await signIn('ana');
    retitle('Ana’s undisclosed drug');
    rememberHeLa();
    await signIn('ben');
    expect([getState().protocol.title, getState().past, remembered()]).toEqual([BLANK, [], []]);
    expect([savedTitles('ana'), savedTitles('ben')]).toEqual([['Ana’s undisclosed drug'], []]);
  });

  it('keeps what a box still held when the session ended', async () => {
    await signIn('ana');
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), {
      target: { value: 'Still typing' },
    });
    await act(async () => sessionManager.clearSession('token_expired'));
    await settle();
    expect(getState().protocol.title).toBe(BLANK);
    expect(savedTitles('ana')).toEqual(['Still typing']);
  });

  it('lets go when another tab logs out, and only then', async () => {
    await signIn('ana');
    retitle('In this tab');
    const inADay = new Date(Date.now() + 86_400_000).toISOString();
    const tokens = { accessTokenExpiry: inADay, refreshTokenExpiry: inADay };
    localStorage.setItem('odysseus-tokens', JSON.stringify(tokens));
    act(() => void window.dispatchEvent(new StorageEvent('storage')));
    await settle();
    expect(getState().protocol.title).toBe('In this tab');
    localStorage.removeItem('odysseus-tokens');
    act(() => void window.dispatchEvent(new StorageEvent('storage')));
    await settle();
    expect([useAuthStore.getState().user, getState().protocol.title]).toEqual([null, BLANK]);
    expect(savedTitles('ana')).toEqual(['In this tab']);
  });
});

async function reloadPage() {
  act(() => useWorkbenchAccountStore.getState().discardAccount('ana'));
  await act(() => useWorkbenchAccountStore.getState().openAccount('ana'));
}

const measureACard = () => act(() => getState().fitCardHeight(getState().protocol.cards[0].id, 9));

describe('the recovery copy of the open protocol', () => {
  it('comes back after a reload, with its file name and whether it was saved', async () => {
    await signIn('ana');
    retitle('Recovered');
    act(() => getState().markSaved('plate.json'));
    await settle();
    await reloadPage();
    const { protocol, fileName } = getState();
    expect([protocol.title, fileName, selectIsDirty(getState())]).toEqual([
      'Recovered',
      'plate.json',
      false,
    ]);
  });

  it('isn’t read again on coming back to the page, which keeps the protocol, its undo and its page', async () => {
    await signIn('ana');
    retitle('Edited');
    act(() =>
      getState().updateProtocol(draft => {
        draft.pages.push({ id: 'second', name: 'Page 2', steps: [] });
      })
    );
    act(() => getState().showPage('second'));
    cleanup();
    render(<App />);
    await settle();
    const { protocol, activePageId, past } = getState();
    expect([protocol.title, activePageId, past.length > 0]).toEqual(['Edited', 'second', true]);
  });

  it('isn’t made for a blank protocol nobody touched', async () => {
    await signIn('ana');
    measureACard();
    await settle();
    expect(savedTitles('ana')).toEqual([]);
  });

  it('stays as it is when it can’t be read, until something is edited', async () => {
    await signIn('ana');
    const { recoverySlot = '' } = useWorkbenchAccountStore.getState();
    const unreadable = {
      fileText: '{"version":1}',
      fileName: '',
      downloadName: 'Older.json',
      isDirty: true,
      savedAt: 0,
    };
    RecoveryCopyService.save(recoverySlot, unreadable);
    await reloadPage();
    measureACard();
    await settle();
    expect([getState().protocol.title, RecoveryCopyService.load(recoverySlot)]).toEqual([
      BLANK,
      unreadable,
    ]);
  });

  it('warns once while the browser has no room for it, and again only after it had', async () => {
    const warning = vi.spyOn(notifications, 'warning').mockReturnValue('');
    await signIn('ana');
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    for (const title of ['One', 'Two']) {
      retitle(title);
      await settle();
    }
    expect(warning.mock.calls).toEqual([
      [
        "This browser is out of space, so unsaved work isn't being backed up. Save your protocol to a file.",
      ],
    ]);
    full.mockRestore();
    retitle('Three');
    await settle();
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it('holds an edit made just before the page goes away', async () => {
    await signIn('ana');
    retitle('Last edit');
    window.dispatchEvent(new Event('pagehide'));
    expect(savedTitles('ana')).toEqual(['Last edit']);
  });

  it('is compact, without the saved file’s indentation', async () => {
    await signIn('ana');
    retitle('Compact');
    await settle();
    expect(RecoveryCopyService.copies('ana')[0].fileText).not.toContain('\n');
  });
});

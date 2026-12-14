import { initChunkErrorRecovery } from './chunkErrorRecovery';

const reload = vi.fn();

const failToLoad = () => {
  const event = new Event('vite:preloadError', { cancelable: true });
  window.dispatchEvent(event);
  return { isHandled: event.defaultPrevented };
};

beforeAll(() => {
  vi.stubGlobal('location', { ...window.location, reload });
  initChunkErrorRecovery();
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-13T12:00:00Z') });
  sessionStorage.clear();
  reload.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(() => vi.unstubAllGlobals());

describe('a part of the app that fails to load', () => {
  it('reloads the page once, then lets the failure show', () => {
    expect(failToLoad()).toEqual({ isHandled: true });
    expect(failToLoad()).toEqual({ isHandled: false });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads again for a later update', () => {
    failToLoad();
    vi.advanceTimersByTime(6 * 60 * 1000);
    expect(failToLoad()).toEqual({ isHandled: true });
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('never reloads without a connection, which would lose the page', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(failToLoad()).toEqual({ isHandled: false });
    expect(reload).not.toHaveBeenCalled();
  });
});

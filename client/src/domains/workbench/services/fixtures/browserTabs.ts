const heldLocks = new Map<string, object>();

export function openBrowserTab(sessionEntries: ReadonlyMap<string, string> = new Map()) {
  const tab = {};
  const session = new Map(sessionEntries);
  const sessionStorage = {
    getItem: (key: string) => session.get(key) ?? null,
    setItem: (key: string, value: string) => void session.set(key, value),
  };
  const locks = {
    request: async (
      name: string,
      _options: LockOptions,
      use: (lock: Lock | null) => Promise<void> | undefined
    ) => {
      await Promise.resolve();
      if (heldLocks.has(name)) return use(null);
      heldLocks.set(name, tab);
      await use({ name, mode: 'exclusive' });
      heldLocks.delete(name);
      return undefined;
    },
    query: () => Promise.resolve({ held: [...heldLocks.keys()].map(name => ({ name })) }),
  };
  vi.stubGlobal('sessionStorage', sessionStorage);
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true });
  return {
    session,
    close: () => {
      for (const [name, holder] of heldLocks) if (holder === tab) heldLocks.delete(name);
    },
  };
}

export function closeBrowser(): void {
  heldLocks.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
}

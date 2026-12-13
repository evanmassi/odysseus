import { closeBrowser, openBrowserTab } from './fixtures/browserTabs';

let clock = 0;

async function openTab(session?: ReadonlyMap<string, string>, userId = 'ana') {
  const browserTab = openBrowserTab(session);
  vi.resetModules();
  const { RecoveryCopyService } = await import('./RecoveryCopyService');
  const slot = await RecoveryCopyService.openSlot(userId);
  return {
    ...browserTab,
    slot,
    service: RecoveryCopyService,
    title: () => RecoveryCopyService.load(slot)?.fileText,
    save: (title: string) =>
      RecoveryCopyService.save(slot, {
        fileText: title,
        fileName: '',
        downloadName: `${title}.json`,
        isDirty: !title.startsWith('Saved'),
        savedAt: clock++,
      }),
    savedTitles: () =>
      RecoveryCopyService.copies(userId)
        .map(copy => copy.fileText)
        .sort(),
  };
}

type Tab = Awaited<ReturnType<typeof openTab>>;

async function openTabsHolding(titles: readonly string[]) {
  const tabs: Tab[] = [];
  for (const title of titles) {
    const tab = await openTab();
    tab.save(title);
    tabs.push(tab);
  }
  return tabs;
}

const closeTabs = (tabs: readonly Tab[]) => tabs.forEach(tab => tab.close());

afterEach(() => {
  vi.restoreAllMocks();
  closeBrowser();
});

describe('the recovery copies of one account’s tabs', () => {
  it('brings back a reloaded tab’s own copy, not the newest one', async () => {
    const [first] = await openTabsHolding(['First tab', 'Second tab']);
    first.close();
    expect((await openTab(first.session)).title()).toBe('First tab');
  });

  it('never takes the copy of a tab that is still open', async () => {
    await openTabsHolding(['First tab']);
    const second = await openTab();
    expect(second.title()).toBeUndefined();
    second.save('Second tab');
    expect(second.savedTitles()).toEqual(['First tab', 'Second tab']);
  });

  it('takes closed tabs’ unsaved work first, newest first, then the last saved one, and tidies older saved ones', async () => {
    const titles = ['Saved earlier', 'Unsaved earlier', 'Unsaved later', 'Saved last'];
    closeTabs(await openTabsHolding(titles));
    const firstOpened = await openTab();
    expect(firstOpened.savedTitles()).toEqual(['Saved last', 'Unsaved earlier', 'Unsaved later']);
    const opened = [firstOpened, await openTab(), await openTab(), await openTab()];
    expect(opened.map(tab => tab.title())).toEqual([
      'Unsaved later',
      'Unsaved earlier',
      'Saved last',
      undefined,
    ]);
  });

  it('leaves the saved copy of an open tab alone while tidying', async () => {
    const [open, ...closed] = await openTabsHolding(['Saved, open', 'Saved earlier', 'Saved last']);
    closeTabs(closed);
    const taker = await openTab();
    expect(taker.title()).toBe('Saved last');
    expect(open.savedTitles()).toEqual(['Saved last', 'Saved, open']);
  });

  it('tidies nothing when a tab comes back, since Firefox restores the others only once they are clicked', async () => {
    const titles = ['Saved first', 'Saved second', 'Saved third'];
    const tabs = await openTabsHolding(titles);
    closeTabs(tabs);
    const restored: Tab[] = [];
    for (const tab of tabs) restored.push(await openTab(tab.session));
    expect(restored.map(tab => tab.title())).toEqual(titles);
  });

  it('gives two tabs opened at once different copies', async () => {
    closeTabs(await openTabsHolding(['Earlier', 'Later']));
    const [first, second] = [await openTab(undefined, 'ben'), await openTab(undefined, 'ben')];
    const slots = await Promise.all([
      first.service.openSlot('ana'),
      second.service.openSlot('ana'),
    ]);
    expect(slots.map(slot => first.service.load(slot)?.fileText).sort()).toEqual([
      'Earlier',
      'Later',
    ]);
  });

  it('gives a duplicated tab its own copy, apart from the original’s', async () => {
    const [original] = await openTabsHolding(['Original']);
    const duplicate = await openTab(original.session);
    duplicate.save('Duplicate');
    expect(duplicate.savedTitles()).toEqual(['Duplicate', 'Original']);
    original.close();
    expect((await openTab(original.session)).title()).toBe('Original');
  });

  it('keeps each account’s copies apart in the same tab', async () => {
    const ana = await openTab();
    ana.save('Ana’s');
    const benSlot = await ana.service.openSlot('ben');
    expect(ana.service.load(benSlot)).toBeUndefined();
    expect(await ana.service.openSlot('ana')).toBe(ana.slot);
    ana.service.removeAll('ben');
    expect(ana.savedTitles()).toEqual(['Ana’s']);
  });

  it('leaves no older copy to bring back when the browser storage is full', async () => {
    const tab = await openTab();
    tab.save('Older');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    expect(() => tab.save('Newer')).not.toThrow();
    expect(tab.savedTitles()).toEqual([]);
  });

  it('still opens, in a slot of its own, when the browser blocks storage or has no tab locks', async () => {
    const [first] = await openTabsHolding(['First tab']);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    expect((await openTab(first.session)).slot).not.toBe(first.slot);
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
    expect(await first.service.openSlot('ben')).toContain(':ben:');
  });
});

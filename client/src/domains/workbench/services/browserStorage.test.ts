import { QUERY_CACHE_KEY } from '@app/cache/cacheStorageKeys';

import { storeInBrowser } from './browserStorage';

const FULL = new DOMException('The quota has been exceeded.', 'QuotaExceededError');

describe('storing in a browser with no room left', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('clears the offline copy of the inventory to make room, since that downloads again', () => {
    localStorage.setItem(QUERY_CACHE_KEY, 'tubes');
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this.getItem(QUERY_CACHE_KEY) !== null) throw FULL;
      setItem.call(this, key, value);
    });
    expect(storeInBrowser('protocol', 'unsaved work')).toBe('stored');
    expect(localStorage.getItem('protocol')).toBe('unsaved work');
  });

  it('says there is no room when clearing it was not enough', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw FULL;
    });
    expect(storeInBrowser('protocol', 'unsaved work')).toBe('full');
  });

  it('says storage is blocked, not full, when the browser refuses it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    expect(storeInBrowser('protocol', 'unsaved work')).toBe('blocked');
  });
});

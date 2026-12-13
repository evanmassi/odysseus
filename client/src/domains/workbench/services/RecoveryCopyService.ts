import { storeInBrowser } from './browserStorage';

const RECOVERY_KEY = 'odysseus-workbench-recovery';

interface RecoveryCopy {
  fileText: string;
  fileName: string;
  downloadName: string;
  isDirty: boolean;
  savedAt: number;
}

const accountKey = (userId: string) => `${RECOVERY_KEY}:${userId}`;

const newSlot = (userId: string) => `${accountKey(userId)}:${crypto.randomUUID()}`;

const slotsOf = (userId: string) =>
  Object.keys(localStorage).filter(key => key.startsWith(`${accountKey(userId)}:`));

const slotsHeldHere = new Set<string>();

function holdSlot(slot: string): Promise<boolean> {
  if (slotsHeldHere.has(slot)) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
    navigator.locks
      .request(slot, { ifAvailable: true }, lock => {
        if (lock) slotsHeldHere.add(slot);
        resolve(lock !== null);
        // PITFALL: this promise never settles, so the browser frees the slot only when the tab closes, reloads or crashes.
        return lock ? new Promise<never>(() => undefined) : undefined;
      })
      .catch(reject);
  });
}

const removeClosedSlot = (slot: string) =>
  navigator.locks.request(slot, { ifAvailable: true }, lock => {
    if (lock) localStorage.removeItem(slot);
  });

async function takeClosedSlot(userId: string): Promise<string | undefined> {
  const { held = [] } = await navigator.locks.query();
  const openSlots = new Set(held.map(lock => lock.name));
  const closed = RecoveryCopyService.copies(userId).filter(({ slot }) => !openSlots.has(slot));
  let taken: string | undefined;
  for (const { slot } of closed) {
    if (!(await holdSlot(slot))) continue;
    taken = slot;
    break;
  }
  const [, ...olderSaved] = closed.filter(copy => !copy.isDirty);
  await Promise.all(olderSaved.map(({ slot }) => removeClosedSlot(slot)));
  return taken;
}

export class RecoveryCopyService {
  static copies(userId: string): (RecoveryCopy & { slot: string })[] {
    try {
      return slotsOf(userId)
        .flatMap(slot => {
          const copy = this.load(slot);
          return copy ? [{ ...copy, slot }] : [];
        })
        .sort((a, b) => Number(b.isDirty) - Number(a.isDirty) || b.savedAt - a.savedAt);
    } catch {
      return [];
    }
  }

  static async openSlot(userId: string): Promise<string> {
    const tabKey = accountKey(userId);
    try {
      const own = sessionStorage.getItem(tabKey);
      if (own && localStorage.getItem(own) !== null && (await holdSlot(own))) return own;
      const slot = (await takeClosedSlot(userId)) ?? newSlot(userId);
      await holdSlot(slot);
      sessionStorage.setItem(tabKey, slot);
      return slot;
    } catch {
      // PITFALL: blocked storage or a page without Web Locks must not keep the workbench from opening; it starts in a slot of its own.
      return newSlot(userId);
    }
  }

  static load(slot: string): RecoveryCopy | undefined {
    try {
      const stored = localStorage.getItem(slot);
      return stored ? (JSON.parse(stored) as RecoveryCopy) : undefined;
    } catch {
      return undefined;
    }
  }

  static save(slot: string, copy: RecoveryCopy) {
    try {
      // PITFALL: the old copy goes first, so a full or blocked localStorage leaves none to restore, never a stale one.
      localStorage.removeItem(slot);
    } catch {
      return 'blocked';
    }
    return storeInBrowser(slot, JSON.stringify(copy));
  }

  static removeAll(userId: string): void {
    for (const slot of slotsOf(userId)) localStorage.removeItem(slot);
  }
}

import { downloadBlob } from '@shared/utils/downloadBlob';

const HANDLE_DATABASE = 'odysseus-workbench-files';
const HANDLE_STORE = 'handles';
const RECENT_LIMIT = 8;
const FILE_TYPES = [
  { description: 'Workbench protocol', accept: { 'application/json': ['.json'] } },
];

type PermissionMode = 'read' | 'readwrite';

export interface ProtocolFileHandle extends FileSystemFileHandle {
  queryPermission: (options: { mode: PermissionMode }) => Promise<PermissionState>;
  requestPermission: (options: { mode: PermissionMode }) => Promise<PermissionState>;
}

interface FilePickerWindow {
  showOpenFilePicker: (options: { types: typeof FILE_TYPES }) => Promise<ProtocolFileHandle[]>;
  showSaveFilePicker: (options: {
    suggestedName: string;
    types: typeof FILE_TYPES;
  }) => Promise<ProtocolFileHandle>;
}

interface FileOwner {
  userId: string;
  recoverySlot: string;
}

const recentKey = (userId: string) => `${userId}:recent`;
const currentKey = ({ userId, recoverySlot }: FileOwner) => `${userId}:current:${recoverySlot}`;

const pickerWindow = () => window as unknown as Window & FilePickerWindow;

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

function openHandleDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(HANDLE_DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(HANDLE_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function runHandleStore<T>(
  mode: IDBTransactionMode,
  act: (store: IDBObjectStore) => IDBRequest<T>
) {
  const database = await openHandleDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(HANDLE_STORE, mode);
    const request = act(transaction.objectStore(HANDLE_STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
  });
}

async function hasPermission(handle: ProtocolFileHandle, mode: PermissionMode) {
  return (
    (await handle.queryPermission({ mode })) === 'granted' ||
    (await handle.requestPermission({ mode })) === 'granted'
  );
}

export class ProtocolFileService {
  static readonly canSaveInPlace = typeof window !== 'undefined' && 'showSaveFilePicker' in window;

  static async pickToOpen(): Promise<ProtocolFileHandle | undefined> {
    try {
      const [handle] = await pickerWindow().showOpenFilePicker({ types: FILE_TYPES });
      return handle;
    } catch (error) {
      if (isAbort(error)) return undefined;
      throw error;
    }
  }

  static async pickToSave(suggestedName: string): Promise<ProtocolFileHandle | undefined> {
    try {
      return await pickerWindow().showSaveFilePicker({ suggestedName, types: FILE_TYPES });
    } catch (error) {
      if (isAbort(error)) return undefined;
      throw error;
    }
  }

  static async read(handle: ProtocolFileHandle): Promise<string | undefined> {
    if (!(await hasPermission(handle, 'read'))) return undefined;
    return (await handle.getFile()).text();
  }

  static async write(handle: ProtocolFileHandle, text: string): Promise<boolean> {
    if (!(await hasPermission(handle, 'readwrite'))) return false;
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
    return true;
  }

  static download(fileName: string, text: string): void {
    downloadBlob(new Blob([text], { type: 'application/json' }), fileName);
  }

  static async recentFiles(userId: string): Promise<ProtocolFileHandle[]> {
    if (!this.canSaveInPlace) return [];
    return (
      (await runHandleStore<ProtocolFileHandle[] | undefined>('readonly', store =>
        store.get(recentKey(userId))
      )) ?? []
    );
  }

  static async currentFile(owner: FileOwner): Promise<ProtocolFileHandle | undefined> {
    if (!this.canSaveInPlace) return undefined;
    return runHandleStore<ProtocolFileHandle | undefined>('readonly', store =>
      store.get(currentKey(owner))
    );
  }

  static async remember(
    handle: ProtocolFileHandle,
    owner: FileOwner
  ): Promise<ProtocolFileHandle[]> {
    const others: ProtocolFileHandle[] = [];
    for (const recent of await this.recentFiles(owner.userId)) {
      if (!(await recent.isSameEntry(handle))) others.push(recent);
    }
    const recent = [handle, ...others].slice(0, RECENT_LIMIT);
    await runHandleStore('readwrite', store => store.put(recent, recentKey(owner.userId)));
    await runHandleStore('readwrite', store => store.put(handle, currentKey(owner)));
    return recent;
  }

  static async forgetCurrentFile(owner: FileOwner): Promise<void> {
    if (!this.canSaveInPlace) return;
    await runHandleStore('readwrite', store => store.delete(currentKey(owner)));
  }

  static async forgetFiles(userId: string): Promise<void> {
    if (!this.canSaveInPlace) return;
    await runHandleStore('readwrite', store =>
      store.delete(IDBKeyRange.bound(`${userId}:`, `${userId}:\uffff`))
    );
  }
}

import {
  parseReferenceList,
  REFERENCE_LISTS,
  type ParsedReferenceEntry,
  type ReferenceEntry,
  type ReferenceList,
  type ReferenceMatch,
} from '../utils/materials/referenceLists';

interface LoadMessage {
  type: 'load';
  files: Record<ReferenceList, string>;
}

interface LookupMessage {
  type: 'lookup';
  id: number;
  keys: string[];
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<LoadMessage | LookupMessage>) => void) | null;
  postMessage: (message: { id: number; matches?: ReferenceMatch[] }) => void;
}

type NameBucket = Record<string, string[]>;
type EntryBucket = Record<string, ReferenceEntry>;

const DATABASE = 'odysseus-reference-lists';
const DATABASE_VERSION = 2;
const FILES_STORE = 'files';
const BUCKETS_STORE = 'buckets';
const NAME_PREFIX_LENGTH = 2;
const ENTRY_BUCKETS = 256;
const GZIP_MAGIC = [0x1f, 0x8b];
const LAST_KEY_CHARACTER = '￿';

const scope = self as unknown as WorkerScope;

const nameBucketKey = (list: ReferenceList, key: string) =>
  `${list}/names/${key.slice(0, NAME_PREFIX_LENGTH)}`;

function entryBucketKey(list: ReferenceList, id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) % ENTRY_BUCKETS;
  return `${list}/entries/${hash}`;
}

const valueOf = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

let files: Record<ReferenceList, string>;
let connection: Promise<IDBDatabase> | undefined;
let storing: Promise<void> | undefined;

function forgetDatabase(): void {
  connection = undefined;
  storing = undefined;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const name of [...database.objectStoreNames]) database.deleteObjectStore(name);
      database.createObjectStore(FILES_STORE);
      database.createObjectStore(BUCKETS_STORE);
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        forgetDatabase();
      };
      database.onclose = forgetDatabase;
      resolve(database);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new Error('Another tab keeps the reference-list database from upgrading'));
    };
  });
}

function openedDatabase(): Promise<IDBDatabase> {
  connection ??= openDatabase().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function download(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const bytes = await response.arrayBuffer();
  const head = new Uint8Array(bytes, 0, GZIP_MAGIC.length);
  if (!GZIP_MAGIC.every((byte, at) => head[at] === byte)) return new TextDecoder().decode(bytes);
  const unzipped = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(unzipped).text();
}

function bucketsOf(list: ReferenceList, entries: readonly ParsedReferenceEntry[]) {
  const buckets = new Map<string, NameBucket | EntryBucket>();
  const bucket = <T extends NameBucket | EntryBucket>(key: string): T => {
    if (!buckets.has(key)) buckets.set(key, {});
    return buckets.get(key) as T;
  };
  for (const { keys, ...entry } of entries) {
    bucket<EntryBucket>(entryBucketKey(list, entry.id))[entry.id] = entry;
    for (const key of keys) {
      const names = bucket<NameBucket>(nameBucketKey(list, key));
      names[key] = [...(names[key] ?? []), entry.id];
    }
  }
  return buckets;
}

async function replaceList(database: IDBDatabase, list: ReferenceList, url: string): Promise<void> {
  const buckets = bucketsOf(list, parseReferenceList(await download(url)));
  const transaction = database.transaction([BUCKETS_STORE, FILES_STORE], 'readwrite', {
    durability: 'strict',
  });
  const store = transaction.objectStore(BUCKETS_STORE);
  store.delete(IDBKeyRange.bound(`${list}/`, `${list}/${LAST_KEY_CHARACTER}`));
  for (const [key, value] of buckets) store.put(value, key);
  transaction.objectStore(FILES_STORE).put(url, list);
  await finished(transaction);
}

async function storeList(database: IDBDatabase, list: ReferenceList): Promise<boolean> {
  const reading = database.transaction(FILES_STORE).objectStore(FILES_STORE);
  const stored = await valueOf<string | undefined>(reading.get(list));
  if (stored === files[list]) return true;
  return replaceList(database, list, files[list]).then(
    () => true,
    () => stored !== undefined
  );
}

async function storeLists(): Promise<void> {
  const database = await openedDatabase();
  let isEveryListStored = true;
  for (const list of REFERENCE_LISTS) {
    isEveryListStored = (await storeList(database, list)) && isEveryListStored;
  }
  if (!isEveryListStored) throw new Error('A reference list could not be downloaded');
}

function storedLists(): Promise<void> {
  storing ??= storeLists().catch(error => {
    storing = undefined;
    throw error;
  });
  return storing;
}

async function lookup(database: IDBDatabase, keys: readonly string[]): Promise<ReferenceMatch[]> {
  const store = database.transaction(BUCKETS_STORE).objectStore(BUCKETS_STORE);
  const read = <T>(key: string) => valueOf<T | undefined>(store.get(key));
  const found = await Promise.all(
    REFERENCE_LISTS.flatMap(list =>
      keys.map(async key => {
        const ids = (await read<NameBucket>(nameBucketKey(list, key)))?.[key] ?? [];
        const entries = await Promise.all(
          ids.map(async id => (await read<EntryBucket>(entryBucketKey(list, id)))?.[id])
        );
        return entries.flatMap(entry => (entry ? [{ ...entry, key, list }] : []));
      })
    )
  );
  return found.flat();
}

scope.onmessage = ({ data }) => {
  if (data.type === 'load') {
    files = data.files;
    return;
  }
  void storedLists()
    .then(async () => lookup(await openedDatabase(), data.keys))
    .then(
      matches => scope.postMessage({ id: data.id, matches }),
      () => scope.postMessage({ id: data.id })
    );
};

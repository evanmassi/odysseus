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
  postMessage: (message: { id: number; matches: ReferenceMatch[] }) => void;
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

function openDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(DATABASE, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    for (const name of [...database.objectStoreNames]) database.deleteObjectStore(name);
    database.createObjectStore(FILES_STORE);
    database.createObjectStore(BUCKETS_STORE);
  };
  return valueOf(request);
}

async function download(url: string): Promise<string> {
  const bytes = await (await fetch(url)).arrayBuffer();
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

async function loadLists(files: Record<ReferenceList, string>): Promise<IDBDatabase> {
  const database = await openDatabase();
  for (const list of REFERENCE_LISTS) {
    const reading = database.transaction(FILES_STORE).objectStore(FILES_STORE);
    if ((await valueOf(reading.get(list))) !== files[list]) {
      await replaceList(database, list, files[list]);
    }
  }
  return database;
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

let loaded: Promise<IDBDatabase | undefined> = Promise.resolve(undefined);

scope.onmessage = ({ data }) => {
  if (data.type === 'load') {
    loaded = loadLists(data.files).catch(() => undefined);
    return;
  }
  void loaded
    .then(database => (database ? lookup(database, data.keys) : []))
    .catch(() => [])
    .then(matches => scope.postMessage({ id: data.id, matches }));
};

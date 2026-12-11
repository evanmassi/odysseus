import type { ReferenceList, ReferenceMatch } from '../utils/materials/referenceLists';

type Files = Record<ReferenceList, string>;
type Reply = { id: number; matches?: ReferenceMatch[] };
type Handler = (() => void) | null;

const LIST_TEXT: Files = {
  cellosaurus: 'id\tname\tsynonyms\tspecies\nCVCL_0030\tHeLa\t\tHuman\n',
  chebi: 'id\tname\tsynonyms\nCHEBI:9168\tsirolimus\trapamycin\n',
  hgnc: 'id\tname\tsynonyms\nHGNC:1516\tCAT\t\n',
  mgi: 'id\tname\tsynonyms\nMGI:88271\tCat\t\n',
};

const filesOf = (version: string): Files => ({
  cellosaurus: `cellosaurus-${version}`,
  chebi: `chebi-${version}`,
  hgnc: `hgnc-${version}`,
  mgi: `mgi-${version}`,
});

const later = (fire: () => void) => setTimeout(fire, 0);

function answered<T>(result: T) {
  const request = { result, onsuccess: null as Handler, onerror: null as Handler };
  later(() => request.onsuccess?.());
  return request;
}

function fakeIndexedDb() {
  const stores = new Map<string, Map<string, unknown>>();
  const connections: { close: () => void; onversionchange: Handler }[] = [];
  let version = 0;
  let isBlocked = false;
  const storeNamed = (name: string) => {
    const store = stores.get(name) ?? new Map<string, unknown>();
    return {
      get: (key: string) => answered(store.get(key)),
      put: (value: unknown, key: string) => answered(store.set(key, value)),
      delete: (range: { includes: (key: string) => boolean }) =>
        answered([...store.keys()].filter(range.includes).forEach(key => store.delete(key))),
    };
  };
  const connection = () => ({
    objectStoreNames: [...stores.keys()],
    onversionchange: null as Handler,
    onclose: null as Handler,
    close: vi.fn(),
    createObjectStore: (name: string) => stores.set(name, new Map()),
    deleteObjectStore: (name: string) => stores.delete(name),
    transaction: () => {
      const transaction = { oncomplete: null as Handler, objectStore: storeNamed };
      later(() => transaction.oncomplete?.());
      return transaction;
    },
  });
  const open = vi.fn((_name: string, wanted: number) => {
    const request = {
      result: connection(),
      onupgradeneeded: null as Handler,
      onsuccess: null as Handler,
      onerror: null as Handler,
      onblocked: null as Handler,
    };
    later(() => {
      if (isBlocked) return request.onblocked?.();
      if (version < wanted) {
        version = wanted;
        request.onupgradeneeded?.();
      }
      connections.push(request.result);
      request.onsuccess?.();
    });
    return request;
  });
  return {
    indexedDB: { open },
    connections,
    blockUpgrades: () => {
      isBlocked = true;
    },
  };
}

let database: ReturnType<typeof fakeIndexedDb>;
let failedDownloads: Map<string, () => Promise<Response>>;

beforeEach(() => {
  database = fakeIndexedDb();
  failedDownloads = new Map();
  vi.stubGlobal('indexedDB', database.indexedDB);
  vi.stubGlobal('IDBKeyRange', {
    bound: (lower: string, upper: string) => ({
      includes: (key: string) => key >= lower && key <= upper,
    }),
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const failure = failedDownloads.get(url);
      failedDownloads.delete(url);
      return failure ? failure() : new Response(LIST_TEXT[url.split('-')[0] as ReferenceList]);
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function startWorker(files: Files) {
  vi.resetModules();
  const replies: Reply[] = [];
  const scope = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    postMessage: (reply: Reply) => replies.push(reply),
  };
  vi.stubGlobal('self', scope);
  await import('./referenceLists.worker');
  scope.onmessage?.({ data: { type: 'load', files } });
  let lastId = 0;
  return async (keys: string[]): Promise<Reply> => {
    lastId += 1;
    const id = lastId;
    scope.onmessage?.({ data: { type: 'lookup', id, keys } });
    return vi.waitFor(() => {
      const reply = replies.find(answer => answer.id === id);
      if (!reply) throw new Error(`Lookup ${id} has no answer`);
      return reply;
    });
  };
}

const namesIn = (reply: Reply) => reply.matches?.map(match => match.name);

describe('the reference-list worker', () => {
  it('says it could not answer while a list is missing, then downloads it again at the next lookup', async () => {
    failedDownloads.set('cellosaurus-v1', () => Promise.reject(new TypeError('Network down')));
    const lookup = await startWorker(filesOf('v1'));
    expect((await lookup(['hela'])).matches).toBeUndefined();
    expect(namesIn(await lookup(['hela']))).toEqual(['HeLa']);
  });

  it('does not keep an error page as a list', async () => {
    failedDownloads.set('cellosaurus-v1', async () => new Response('Bad gateway', { status: 502 }));
    const lookup = await startWorker(filesOf('v1'));
    await lookup(['hela']);
    expect(namesIn(await lookup(['hela']))).toEqual(['HeLa']);
  });

  it('keeps answering from the stored lists when a newer list fails to download', async () => {
    await (
      await startWorker(filesOf('v1'))
    )(['hela']);
    failedDownloads.set('cellosaurus-v2', () => Promise.reject(new TypeError('Network down')));
    const lookup = await startWorker(filesOf('v2'));
    expect(namesIn(await lookup(['hela', 'rapamycin']))).toEqual(['HeLa', 'sirolimus']);
  });

  it('answers instead of waiting forever when another tab blocks the database upgrade', async () => {
    database.blockUpgrades();
    const lookup = await startWorker(filesOf('v1'));
    expect((await lookup(['hela'])).matches).toBeUndefined();
  });

  it('lets go of the database when another tab needs to upgrade it, and opens it again after', async () => {
    const lookup = await startWorker(filesOf('v1'));
    await lookup(['hela']);
    const [connection] = database.connections;
    connection.onversionchange?.();
    expect(connection.close).toHaveBeenCalled();
    expect(namesIn(await lookup(['hela']))).toEqual(['HeLa']);
    expect(database.indexedDB.open).toHaveBeenCalledTimes(2);
  });
});

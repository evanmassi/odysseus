import type { ReferenceListService as Service } from './ReferenceListService';

class FakeWorker {
  static started: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  posted: { id?: number }[] = [];
  terminate = vi.fn();

  constructor() {
    FakeWorker.started.push(this);
  }

  postMessage(message: { id?: number }) {
    this.posted.push(message);
  }
}

const outcomeOf = (lookup: Promise<unknown>) =>
  Promise.race([
    lookup.then(
      () => 'answered',
      () => 'failed'
    ),
    new Promise(resolve => setTimeout(resolve, 50, 'still waiting')),
  ]);

let ReferenceListService: typeof Service;

beforeEach(async () => {
  FakeWorker.started = [];
  vi.stubGlobal('Worker', FakeWorker);
  vi.resetModules();
  ({ ReferenceListService } = await import('./ReferenceListService'));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('looking names up through the list worker', () => {
  it.each(['onerror', 'onmessageerror'] as const)(
    'ends waiting lookups when the worker breaks (%s), and starts a new worker for the next one',
    async handler => {
      const lookup = ReferenceListService.lookup(['hela']);
      FakeWorker.started[0][handler]?.();
      expect(await outcomeOf(lookup)).toBe('failed');
      void ReferenceListService.lookup(['hela']).catch(() => undefined);
      expect(FakeWorker.started).toHaveLength(2);
    }
  );

  it('fails a lookup the lists could not answer, so it is not kept as “no matches”', async () => {
    const lookup = ReferenceListService.lookup(['hela']);
    const [worker] = FakeWorker.started;
    worker.onmessage?.({ data: { id: worker.posted.at(-1)?.id } });
    expect(await outcomeOf(lookup)).toBe('failed');
  });
});

import { ReferenceListLoadJob } from '@infrastructure/jobs/ReferenceListLoadJob';
import { ReferenceListRepository } from '@infrastructure/repositories/ReferenceListRepository';

import { setupTestDatabase, truncateAll } from './setup/testDb';

import type { PostgresContext } from '@infrastructure/database/PostgresContext';

describe('reference lists', () => {
  let context: PostgresContext;
  let repo: ReferenceListRepository;

  beforeAll(async () => {
    context = await setupTestDatabase();
    repo = new ReferenceListRepository(context);
  });

  afterEach(async () => {
    await truncateAll(context);
  });

  afterAll(async () => {
    await context.close();
  });

  it('finds an entry by any of its names, and a reload replaces the whole list', async () => {
    await repo.replaceList('hgnc', 'first', [
      { id: 'HGNC:8760', name: 'PDCD1', keys: ['pdcd1', 'pd1', 'cd279'], facts: {} },
      { id: 'HGNC:6018', name: 'IL6', keys: ['il6'], facts: {} },
    ]);
    expect(await repo.findByKeys(['cd279', 'unknown'])).toEqual([
      { key: 'cd279', list: 'hgnc', id: 'HGNC:8760', name: 'PDCD1', facts: {} },
    ]);
    await repo.replaceList('hgnc', 'second', [
      { id: 'HGNC:6018', name: 'IL6', keys: ['il6', 'bsf2'], facts: { note: 'x' } },
    ]);
    expect(await repo.findByKeys(['cd279'])).toEqual([]);
    expect(await repo.findByKeys(['bsf2'])).toEqual([
      { key: 'bsf2', list: 'hgnc', id: 'HGNC:6018', name: 'IL6', facts: { note: 'x' } },
    ]);
    expect(await repo.loadedHash('hgnc')).toBe('second');
  });

  it('loads the committed lists once and skips them while their files are unchanged', async () => {
    const job = new ReferenceListLoadJob(repo);
    await job.run();
    const hela = await repo.findByKeys(['hela']);
    expect(hela).toContainEqual(
      expect.objectContaining({
        list: 'cellosaurus',
        id: 'CVCL_0030',
        facts: expect.objectContaining({
          species: 'Human',
          sex: 'Female',
          tissue: 'Uterus, cervix',
        }),
      })
    );
    const replaceList = jest.spyOn(repo, 'replaceList');
    await job.run();
    expect(replaceList).not.toHaveBeenCalled();
  });
});

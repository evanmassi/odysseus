import type {
  ReferenceListEntry,
  ReferenceListRepository as IReferenceListRepository,
} from '@domain/repositories/ReferenceListRepository';
import type { Queryable } from '@infrastructure/database/Queryable';

import type { ReferenceList, ReferenceMatch } from '@odysseus/shared-schemas';
import type { PoolClient } from 'pg';

const ENTRIES_PER_INSERT = 5000;
const NAMES_PER_INSERT = 20000;
const MOST_MATCHES = 500;
const REFERENCE_LOAD_LOCK_ID = 839202;

const batchesOf = <T>(rows: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(rows.length / size) }, (_, at) =>
    rows.slice(at * size, (at + 1) * size)
  );

async function insertEntries(
  client: PoolClient,
  list: ReferenceList,
  entries: readonly ReferenceListEntry[]
): Promise<void> {
  for (const batch of batchesOf(entries, ENTRIES_PER_INSERT)) {
    await client.query(
      `INSERT INTO reference_entries (list, id, name, facts)
       SELECT $1, id, name, facts FROM unnest($2::text[], $3::text[], $4::jsonb[]) AS t(id, name, facts)`,
      [
        list,
        batch.map(entry => entry.id),
        batch.map(entry => entry.name),
        batch.map(entry => JSON.stringify(entry.facts)),
      ]
    );
  }
}

async function insertNames(
  client: PoolClient,
  list: ReferenceList,
  entries: readonly ReferenceListEntry[]
): Promise<void> {
  const names = entries.flatMap(entry => entry.keys.map(key => [key, entry.id] as const));
  for (const batch of batchesOf(names, NAMES_PER_INSERT)) {
    await client.query(
      `INSERT INTO reference_names (key, list, entry_id)
       SELECT key, $1, entry_id FROM unnest($2::text[], $3::text[]) AS t(key, entry_id)
       ON CONFLICT DO NOTHING`,
      [list, batch.map(([key]) => key), batch.map(([, entryId]) => entryId)]
    );
  }
}

export class ReferenceListRepository implements IReferenceListRepository {
  constructor(private context: Queryable) {}

  async findByKeys(keys: readonly string[]): Promise<ReferenceMatch[]> {
    return this.context.queryMany<ReferenceMatch>(
      `SELECT n.key, e.list, e.id, e.name, e.facts
       FROM reference_names n
       JOIN reference_entries e ON e.list = n.list AND e.id = n.entry_id
       WHERE n.key = ANY($1::text[])
       ORDER BY n.key, e.list, e.id
       LIMIT ${MOST_MATCHES}`,
      [keys]
    );
  }

  async loadedHash(list: ReferenceList): Promise<string | undefined> {
    const row = await this.context.queryOne<{ content_hash: string }>(
      'SELECT content_hash FROM reference_list_files WHERE list = $1',
      [list]
    );
    return row?.content_hash;
  }

  async replaceList(
    list: ReferenceList,
    contentHash: string,
    entries: readonly ReferenceListEntry[]
  ): Promise<void> {
    await this.context.transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [REFERENCE_LOAD_LOCK_ID]);
      await client.query('DELETE FROM reference_names WHERE list = $1', [list]);
      await client.query('DELETE FROM reference_entries WHERE list = $1', [list]);
      await insertEntries(client, list, entries);
      await insertNames(client, list, entries);
      await client.query(
        `INSERT INTO reference_list_files (list, content_hash) VALUES ($1, $2)
         ON CONFLICT (list) DO UPDATE SET content_hash = EXCLUDED.content_hash, loaded_at = NOW()`,
        [list, contentHash]
      );
    });
  }
}

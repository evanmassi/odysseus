import type { Migration } from './migrationRunner';
import type { Pool } from 'pg';

export const migration039: Migration = {
  id: 39,
  name: 'create_reference_lists',
  async up(pool: Pool): Promise<void> {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS reference_list_files (
        list TEXT PRIMARY KEY,
        content_hash TEXT NOT NULL,
        loaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reference_entries (
        list TEXT NOT NULL,
        id TEXT NOT NULL,
        name TEXT NOT NULL,
        facts JSONB NOT NULL DEFAULT '{}',
        PRIMARY KEY (list, id)
      );

      CREATE TABLE IF NOT EXISTS reference_names (
        key TEXT NOT NULL,
        list TEXT NOT NULL,
        entry_id TEXT NOT NULL,
        PRIMARY KEY (key, list, entry_id)
      );
    `);
  },
};

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

import {
  normalizeMaterialKey,
  REFERENCE_LISTS,
  type ReferenceList,
} from '@odysseus/shared-schemas';

import type {
  ReferenceListEntry,
  ReferenceListRepository,
} from '@domain/repositories/ReferenceListRepository';
import { logger } from '@infrastructure/logging/logger';

const REFERENCE_LISTS_DIR = resolve(__dirname, '../../../reference-lists');
const ENTRY_COLUMNS = ['id', 'name', 'synonyms'];

export function parseReferenceList(tsv: string): ReferenceListEntry[] {
  const [header, ...lines] = tsv.split('\n').filter(Boolean);
  const factColumns = header.split('\t').slice(ENTRY_COLUMNS.length);
  return lines.map(line => {
    const [id, name, synonyms, ...facts] = line.split('\t');
    const names = [name, ...synonyms.split('|')];
    return {
      id,
      name,
      keys: [...new Set(names.map(normalizeMaterialKey).filter(Boolean))],
      facts: Object.fromEntries(
        factColumns.flatMap((column, at) => (facts[at] ? [[column, facts[at]]] : []))
      ),
    };
  });
}

export class ReferenceListLoadJob {
  constructor(private repository: ReferenceListRepository) {}

  async run(): Promise<void> {
    for (const list of REFERENCE_LISTS) {
      try {
        await this.loadIfChanged(list);
      } catch (error) {
        logger.error(`Reference list ${list} failed to load`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  private async loadIfChanged(list: ReferenceList): Promise<void> {
    const file = readFileSync(join(REFERENCE_LISTS_DIR, `${list}.tsv.gz`));
    const contentHash = createHash('sha256').update(file).digest('hex');
    if ((await this.repository.loadedHash(list)) === contentHash) return;
    const startedAt = Date.now();
    const entries = parseReferenceList(gunzipSync(file).toString('utf8'));
    await this.repository.replaceList(list, contentHash, entries);
    logger.info(`Reference list ${list} loaded`, {
      entries: entries.length,
      duration: `${Date.now() - startedAt}ms`,
    });
  }
}

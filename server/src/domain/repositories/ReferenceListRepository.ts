import type { ReferenceList, ReferenceMatch } from '@odysseus/shared-schemas';

export interface ReferenceListEntry {
  id: string;
  name: string;
  keys: string[];
  facts: Record<string, string>;
}

export interface ReferenceListRepository {
  findByKeys(keys: readonly string[]): Promise<ReferenceMatch[]>;
  loadedHash(list: ReferenceList): Promise<string | undefined>;
  replaceList(
    list: ReferenceList,
    contentHash: string,
    entries: readonly ReferenceListEntry[]
  ): Promise<void>;
}

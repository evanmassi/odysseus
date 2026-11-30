import type { ReferenceListRepository } from '@domain/repositories/ReferenceListRepository';

import type { ReferenceMatch } from '@odysseus/shared-schemas';

export class ReferenceListApplicationService {
  constructor(private repository: ReferenceListRepository) {}

  async lookup(keys: readonly string[]): Promise<ReferenceMatch[]> {
    return this.repository.findByKeys([...new Set(keys)]);
  }
}

import { referenceLookupResponseSchema, type ReferenceMatch } from '@odysseus/shared-schemas';

import { httpClient } from '@infra/api';

export class ReferenceListService {
  private static readonly BASE_PATH = '/reference-lists';

  static async lookup(keys: readonly string[]): Promise<ReferenceMatch[]> {
    const response = await httpClient.postData(
      `${this.BASE_PATH}/lookup`,
      { keys },
      referenceLookupResponseSchema
    );
    return response.matches;
  }
}

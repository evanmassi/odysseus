import { act, waitFor } from '@testing-library/react';

import type { ReferenceMatch } from '../referenceLists';

export const LISTED_ONLY: readonly ReferenceMatch[] = [
  { key: 'ncih1975', list: 'cellosaurus', id: 'CVCL_1511', name: 'NCI-H1975', facts: {} },
  { key: 'ectoine', list: 'chebi', id: 'CHEBI:27592', name: 'ectoine', facts: {} },
];

export const lookUpListed = vi.fn((keys: readonly string[]) =>
  Promise.resolve(LISTED_ONLY.filter(match => keys.includes(match.key)))
);

export async function listsAnswered(key: string): Promise<void> {
  await waitFor(() =>
    expect(lookUpListed.mock.calls.some(([keys]) => keys.includes(key))).toBe(true)
  );
  await act(() => new Promise(resolve => setTimeout(resolve, 0)));
}

const ROW_LETTERS = 'ABCDEFGHIJKLMNOP';

interface WellKeyParts {
  ownerId: string;
  index: string | undefined;
  label: string;
}

export const rowLetter = (row: number): string => ROW_LETTERS[row];

export const plateWellKey = (plateId: string, label: string): string => `${plateId}:${label}`;

export const otherLabwareKey = (setId: string, index: number): string => `${setId}#${index}:1`;

export function readWellKey(key: string): WellKeyParts {
  const [owner, label = ''] = key.split(':');
  const [ownerId, index] = owner.split('#');
  return { ownerId, index, label };
}

export const withWellOwner = (key: string, ownerId: string): string =>
  `${ownerId}${key.slice(readWellKey(key).ownerId.length)}`;

export function isLabelWithin(label: string, rows: number, cols: number): boolean {
  const row = ROW_LETTERS.indexOf(label[0]);
  const col = Number(label.slice(1));
  return row >= 0 && row < rows && col >= 1 && col <= cols;
}

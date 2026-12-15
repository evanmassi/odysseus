import type { LabwareShape } from './labwareSizing';

export type PartRole = 'cap' | 'body' | 'rim';

export type ShapePart =
  | { role: PartRole; rect: readonly [x: number, y: number, w: number, h: number, rx?: number] }
  | { role: PartRole; path: string }
  | { role: PartRole; circle: readonly [cx: number, cy: number, r: number] };

export const SHAPE_PARTS: Readonly<Record<LabwareShape, readonly ShapePart[]>> = {
  flask25: [
    { role: 'cap', rect: [18, 2, 24, 12, 2] },
    { role: 'body', rect: [22, 14, 16, 6] },
    { role: 'body', path: 'M6 34 L21 20 H39 L54 34 V84 Q54 88 50 88 H10 Q6 88 6 84 Z' },
  ],
  flask75: [
    { role: 'cap', rect: [22, 2, 20, 12, 2] },
    { role: 'body', rect: [25, 14, 14, 6] },
    { role: 'body', path: 'M4 46 Q4 21 23 20 H41 Q60 21 60 46 V90 Q60 94 56 94 H8 Q4 94 4 90 Z' },
  ],
  flask175: [
    { role: 'cap', rect: [28, 2, 20, 11, 2] },
    { role: 'body', rect: [31, 13, 14, 5] },
    { role: 'body', path: 'M4 38 Q4 19 26 18 H50 Q72 19 72 38 V94 Q72 98 68 98 H8 Q4 98 4 94 Z' },
  ],
  dish: [
    { role: 'body', circle: [50, 50, 47] },
    { role: 'rim', circle: [50, 50, 41] },
  ],
  micro: [
    { role: 'cap', rect: [0, 5, 7, 5, 1.5] },
    { role: 'cap', rect: [4, 3, 40, 8, 3] },
    { role: 'body', rect: [8, 11, 30, 4, 1] },
    { role: 'body', path: 'M9 15 H37 L35 44 L26 92 Q23 96 20 92 L11 44 Z' },
  ],
  facs: [
    { role: 'cap', rect: [2, 2, 26, 18, 2] },
    { role: 'cap', rect: [0, 19, 30, 3, 1] },
    { role: 'body', path: 'M6 22 H24 V99 A9 9 0 0 1 6 99 Z' },
  ],
  conical15: [
    { role: 'cap', rect: [3, 2, 30, 11, 2] },
    { role: 'body', path: 'M5 13 H31 V88 L22 106 Q18 110 14 106 L5 88 Z' },
  ],
  conical50: [
    { role: 'cap', rect: [2, 2, 52, 14, 3] },
    { role: 'body', path: 'M5 16 H51 V80 L33 100 Q28 104 23 100 L5 80 Z' },
  ],
};

const ARGUMENT_COUNTS: Readonly<Record<string, number>> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  Q: 4,
  A: 7,
  Z: 0,
};
const X_ARGUMENTS: Readonly<Record<string, readonly number[]>> = {
  M: [0],
  L: [0],
  H: [0],
  V: [],
  Q: [0, 2],
  A: [5],
  Z: [],
};

function pathXs(path: string): number[] {
  const xs: number[] = [];
  let command = '';
  let numbers: number[] = [];
  for (const token of path.match(/[A-Z]|-?\d*\.?\d+/g) ?? []) {
    if (/[A-Z]/.test(token)) {
      command = token;
      numbers = [];
      continue;
    }
    numbers.push(Number(token));
    if (numbers.length < ARGUMENT_COUNTS[command]) continue;
    xs.push(...X_ARGUMENTS[command].map(index => numbers[index]));
    numbers = [];
  }
  return xs;
}

const partXs = (part: ShapePart): number[] =>
  'rect' in part
    ? [part.rect[0], part.rect[0] + part.rect[2]]
    : 'circle' in part
      ? [part.circle[0] - part.circle[2], part.circle[0] + part.circle[2]]
      : pathXs(part.path);

export function bodySpanOf(shape: LabwareShape): readonly [left: number, right: number] {
  const xs = SHAPE_PARTS[shape].filter(part => part.role === 'body').flatMap(partXs);
  return [Math.min(...xs), Math.max(...xs)];
}

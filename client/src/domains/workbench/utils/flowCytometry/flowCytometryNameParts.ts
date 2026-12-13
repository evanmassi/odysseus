import { nameKey } from '../formulas/boardCalculation';

export interface NameLengths {
  short: string;
  full: string;
}

const isSaidIn = (text: string, part: string): boolean =>
  ` ${nameKey(text)} `.includes(` ${nameKey(part)} `);

const filledParts = (parts: readonly string[]): string[] =>
  parts.map(part => part.trim()).filter(Boolean);

export function nameSaidOnce(parts: readonly string[]): string {
  const filled = filledParts(parts);
  const isRepeat = (part: string, at: number) =>
    filled.some(
      (other, otherAt) =>
        otherAt !== at && isSaidIn(other, part) && (otherAt < at || !isSaidIn(part, other))
    );
  return filled.filter((part, at) => !isRepeat(part, at)).join(' ');
}

export const nameLengths = (parts: readonly string[]): NameLengths => ({
  short: nameSaidOnce(parts),
  full: filledParts(parts).join(' '),
});

export function distinctNames(choices: readonly NameLengths[]): string[] {
  const fullNamesByKey = new Map<string, Set<string>>();
  for (const { short, full } of choices) {
    for (const key of [nameKey(short), nameKey(full)]) {
      fullNamesByKey.set(key, (fullNamesByKey.get(key) ?? new Set()).add(nameKey(full)));
    }
  }
  return choices.map(({ short, full }) =>
    fullNamesByKey.get(nameKey(short))?.size === 1 ? short : full
  );
}

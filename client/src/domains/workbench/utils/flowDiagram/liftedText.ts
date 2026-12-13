interface TextRange {
  start: number;
  end: number;
}

interface Replacement extends TextRange {
  text: string;
}

const BRACKETED = /\s*([([])([^()[\]]*)([)\]])/g;
const LEAD_IN_BRACKETS = /[\s,;]*(?:\b(?:at|for|in|with)\s+)?$/;
const LOOSE_START = /^(?:[\s,;:.&/~≈·]|[–—-](?=\s|$)|(?:and|at|for|or|then)\b)+/i;
const LOOSE_END = /(?:[\s,;:&/~≈·]|(?<=\s|^)[–—-]|\b(?:and|at|for|or|then))+$/i;

const replaced = (text: string, replacements: readonly Replacement[]): string =>
  [...replacements]
    .sort((a, b) => b.start - a.start)
    .reduce(
      (rest, { start, end, text: shown }) => rest.slice(0, start) + shown + rest.slice(end),
      text
    );

const liftedFrom = (text: string, range: TextRange, lead: RegExp): Replacement => {
  const leadLength = lead.exec(text.slice(0, range.start))?.[0].length ?? 0;
  return { start: range.start - leadLength, end: range.end, text: '' };
};

export function withoutLifted(text: string, lifted: readonly TextRange[], lead: RegExp): string {
  const inBrackets = new Set<TextRange>();
  const replacements: Replacement[] = [];
  for (const match of text.matchAll(BRACKETED)) {
    const [whole, , inner] = match;
    const start = match.index ?? 0;
    const end = start + whole.length;
    const innerStart = end - 1 - inner.length;
    const inside = lifted.filter(range => range.start >= innerStart && range.end < end);
    if (!inside.length) continue;
    for (const range of inside) inBrackets.add(range);
    const left = replaced(
      inner,
      inside.map(range =>
        liftedFrom(
          inner,
          { start: range.start - innerStart, end: range.end - innerStart },
          LEAD_IN_BRACKETS
        )
      )
    )
      .replace(LOOSE_START, '')
      .replace(LOOSE_END, '');
    replacements.push(
      left ? { start: innerStart, end: end - 1, text: left } : { start, end, text: '' }
    );
  }
  for (const range of lifted) {
    if (!inBrackets.has(range)) replacements.push(liftedFrom(text, range, lead));
  }
  return replaced(text, replacements);
}

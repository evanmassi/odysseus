const TYPED_WORD_BREAK = /\s+/;
const TEXT_WORD_BREAK = /[\s-]+/;
const TYPED_WORD_OR_HYPHEN_BREAK = /\s+|(?<=\S)-(?=\S)/;

export function matchesWordStarts(text: string, typed: string): boolean {
  const words = typed.toLowerCase().split(TYPED_WORD_BREAK).filter(Boolean);
  const parts = text.toLowerCase().split(TEXT_WORD_BREAK);
  return words.every(word => parts.some(part => part.startsWith(word)));
}

export function matchesWordStartsInOrder(text: string, typed: string): boolean {
  const words = typed.toLowerCase().split(TYPED_WORD_OR_HYPHEN_BREAK).filter(Boolean);
  const parts = text.toLowerCase().split(TEXT_WORD_BREAK);
  let next = 0;
  return words.every(word => {
    const found = parts.findIndex((part, index) => index >= next && part.startsWith(word));
    next = found + 1;
    return found >= 0;
  });
}

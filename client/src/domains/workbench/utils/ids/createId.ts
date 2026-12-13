const HAS_LETTER = /[a-f]/;

export function createId(): string {
  const id = crypto.randomUUID().slice(0, 8);
  // PITFALL: JavaScript lists all-digit keys first, so an id of digits alone would reorder any record keyed by it.
  return HAS_LETTER.test(id) ? id : createId();
}

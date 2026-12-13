export interface NameReference {
  name: string;
  id?: string;
}

export type ReferencePart =
  | { kind: 'text'; text: string }
  | ({ kind: 'reference' } & NameReference);

export const REFERENCE_ATTRIBUTE = 'data-ref';
// PITFALL: web pages use data-ref too, so only a span that can't be typed in counts as one of our quotes.
export const REFERENCE_ELEMENT = `[${REFERENCE_ATTRIBUTE}][contenteditable="false"]`;
export const REFERENCE_TOKEN = /\{[^{}]+\}/g;
export const TYPED_REFERENCE = /\{([^{}]*)$/;
const WHOLE_REFERENCE = /^\{([^{}]+)\}$/;
const ID_BREAK = '|';
const ESCAPES: Readonly<Record<string, string>> = {
  '%': '%25',
  '|': '%7C',
  '{': '%7B',
  '}': '%7D',
};
const CHARACTERS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ESCAPES).map(([character, escape]) => [escape, character])
);
const NEEDS_ESCAPE = /[|{}]|%(?=25|7C|7B|7D)/g;
const ESCAPE = /%25|%7C|%7B|%7D/g;

const escaped = (text: string) => text.replace(NEEDS_ESCAPE, character => ESCAPES[character]);
const unescaped = (text: string) => text.replace(ESCAPE, escape => CHARACTERS[escape]);

export function readReferenceBody(body: string): NameReference {
  const at = body.lastIndexOf(ID_BREAK);
  if (at < 0) return { name: unescaped(body.trim()) };
  return { name: unescaped(body.slice(0, at).trim()), id: unescaped(body.slice(at + 1)) };
}

export const referenceBody = ({ name, id }: NameReference): string =>
  id === undefined ? escaped(name) : `${escaped(name)}${ID_BREAK}${escaped(id)}`;

export const referenceText = (reference: NameReference): string => `{${referenceBody(reference)}}`;

export function readReference(text: string): NameReference {
  const whole = WHOLE_REFERENCE.exec(text.trim());
  return whole ? readReferenceBody(whole[1]) : { name: text.trim() };
}

export function referenceParts(text: string): ReferencePart[] {
  const parts: ReferencePart[] = [];
  let consumed = 0;
  for (const match of text.matchAll(REFERENCE_TOKEN)) {
    const start = match.index ?? 0;
    if (start > consumed) parts.push({ kind: 'text', text: text.slice(consumed, start) });
    parts.push({ kind: 'reference', ...readReferenceBody(match[0].slice(1, -1)) });
    consumed = start + match[0].length;
  }
  if (consumed < text.length) parts.push({ kind: 'text', text: text.slice(consumed) });
  return parts;
}

export const shownReferences = (text: string): string =>
  referenceParts(text)
    .map(part => (part.kind === 'text' ? part.text : part.name))
    .join('');

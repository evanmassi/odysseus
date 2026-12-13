import { readReferenceBody, type NameReference } from './nameReferences';
import { FORMULA_LITERAL_UNITS } from './quantities';

export const FORMULA_FUNCTIONS = ['round up', 'round down', 'round', 'at least'] as const;

export type FormulaFunction = (typeof FORMULA_FUNCTIONS)[number];

export type Operator = '+' | '-' | '*' | '/';

export type FormulaNode =
  | { kind: 'number'; value: number; unit: string }
  | ({ kind: 'ref' } & NameReference)
  | { kind: 'group'; inner: FormulaNode }
  | { kind: 'negate'; operand: FormulaNode }
  | { kind: 'call'; name: FormulaFunction; args: FormulaNode[] }
  | { kind: 'binary'; operator: Operator; left: FormulaNode; right: FormulaNode };

type TokenKind =
  | { kind: 'op'; text: string }
  | { kind: 'number'; value: number; unit: string }
  | { kind: 'function'; name: FormulaFunction }
  | ({ kind: 'name' } & NameReference)
  | ({ kind: 'reference' } & NameReference)
  | { kind: 'unknown'; text: string };

type Token = TokenKind & { start: number; end: number };

export class FormulaError extends Error {
  constructor(
    message: string,
    readonly detail: {
      missingName?: string;
      blankId?: string;
      isCycle?: boolean;
      isWaiting?: boolean;
    } = {}
  ) {
    super(message);
  }
}

export const OPERATOR_SYMBOLS: Record<Operator, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

const FUNCTION_PATTERN = new RegExp(
  `^(${[...FORMULA_FUNCTIONS].sort((a, b) => b.length - a.length).join('|')})\\s*(?=\\()`,
  'i'
);
const NUMBER_PATTERN = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/;
const OPERATOR_CHARACTERS = '+-*/(),';
const TYPED_OPERATORS: Readonly<Record<string, string>> = {
  '−': '-',
  '×': '*',
  '·': '*',
  '÷': '/',
};
const UNKNOWN_NAME = /^[^+\-*/(),{−×·÷]+/;
const UNKNOWN_WORD = /^[^\s+\-*/(),{−×·÷]+/;
const TIMES_TYPED_AS_X = /^x(?=[\s\d({])/i;
const MICRO_TYPED_AS_U = /^u(?=[LgM])/;
const REFERENCE_AT_START = /^\{([^{}]+)\}/;

const isWordCharacter = (character: string | undefined) => /[A-Za-z0-9_µ°]/.test(character ?? '');

const operatorOf = (character: string): string | undefined =>
  TYPED_OPERATORS[character] ?? (OPERATOR_CHARACTERS.includes(character) ? character : undefined);

function numberAtStart(rest: string) {
  const number = NUMBER_PATTERN.exec(rest);
  if (!number) return undefined;
  const unitStart = number[0].length + (/^ */.exec(rest.slice(number[0].length))?.[0].length ?? 0);
  const after = rest.slice(unitStart).replace(MICRO_TYPED_AS_U, 'µ');
  const unit =
    FORMULA_LITERAL_UNITS.find(id => after.startsWith(id) && !isWordCharacter(after[id.length])) ??
    '';
  return {
    value: parseFloat(number[0]),
    unit,
    length: unit ? unitStart + unit.length : number[0].length,
  };
}

const endsAmount = (token: Token | undefined): boolean =>
  token?.kind === 'op' ? token.text === ')' : !!token && token.kind !== 'function';

function tokenize(source: string, names: readonly string[]): Token[] {
  const longestFirst = [...names].sort((a, b) => b.length - a.length);
  const tokens: Token[] = [];
  let index = 0;
  const take = (token: TokenKind, length: number) => {
    tokens.push({ ...token, start: index, end: index + length });
    index += length;
  };
  while (index < source.length) {
    const character = source[index];
    if (/\s/.test(character)) {
      index++;
      continue;
    }
    const operator = operatorOf(character);
    if (operator) {
      take({ kind: 'op', text: operator }, 1);
      continue;
    }
    const rest = source.slice(index);
    const reference = REFERENCE_AT_START.exec(rest);
    if (reference) {
      take({ kind: 'reference', ...readReferenceBody(reference[1]) }, reference[0].length);
      continue;
    }
    const call = FUNCTION_PATTERN.exec(rest);
    if (call) {
      const name = call[1].toLowerCase().replace(/\s+/g, ' ') as FormulaFunction;
      take({ kind: 'function', name }, call[0].length);
      continue;
    }
    const number = numberAtStart(rest);
    const name = longestFirst.find(
      candidate =>
        rest.slice(0, candidate.length).toLowerCase() === candidate.toLowerCase() &&
        !isWordCharacter(rest[candidate.length])
    );
    if (name && name.length > (number?.length ?? 0)) {
      take({ kind: 'name', name }, name.length);
      continue;
    }
    if (number) {
      take({ kind: 'number', value: number.value, unit: number.unit }, number.length);
      continue;
    }
    const isSignExpected = endsAmount(tokens.at(-1));
    if (isSignExpected && TIMES_TYPED_AS_X.test(rest)) {
      take({ kind: 'op', text: '*' }, 1);
      continue;
    }
    const unknownPattern = isSignExpected ? UNKNOWN_WORD : UNKNOWN_NAME;
    const unknown = unknownPattern.exec(rest)?.[0] ?? character;
    take({ kind: 'unknown', text: unknown.trim() }, unknown.length);
  }
  return tokens;
}

function tokenText(token: Token): string {
  if (token.kind === 'op') return OPERATOR_SYMBOLS[token.text as Operator] ?? token.text;
  if (token.kind === 'number') return String(token.value);
  if (token.kind === 'unknown') return token.text;
  return token.name;
}

function parseTokens(tokens: Token[]): FormulaNode {
  let index = 0;
  const isOperator = (text: string) => {
    const token = tokens[index];
    return token?.kind === 'op' && token.text === text;
  };
  const expect = (text: string) => {
    if (!isOperator(text)) throw new FormulaError(`Missing '${text}'`);
    index++;
  };

  const expression = (): FormulaNode => {
    let node = term();
    while (isOperator('+') || isOperator('-')) {
      const operator = (tokens[index++] as { text: Operator }).text;
      node = { kind: 'binary', operator, left: node, right: term() };
    }
    return node;
  };
  const term = (): FormulaNode => {
    let node = factor();
    while (isOperator('*') || isOperator('/')) {
      const operator = (tokens[index++] as { text: Operator }).text;
      node = { kind: 'binary', operator, left: node, right: factor() };
    }
    return node;
  };
  const factor = (): FormulaNode => {
    if (isOperator('-')) {
      index++;
      return { kind: 'negate', operand: factor() };
    }
    return primary();
  };
  const primary = (): FormulaNode => {
    const token = tokens[index++];
    if (!token) throw new FormulaError('The formula stops too early');
    if (token.kind === 'number') return { kind: 'number', value: token.value, unit: token.unit };
    if (token.kind === 'name' || token.kind === 'reference')
      return { kind: 'ref', name: token.name, id: token.id };
    if (token.kind === 'unknown') {
      throw new FormulaError(`'${token.text}' isn't a value or calculation on this board`, {
        missingName: token.text,
      });
    }
    if (token.kind === 'function') {
      expect('(');
      const args = [expression()];
      while (isOperator(',')) {
        index++;
        args.push(expression());
      }
      expect(')');
      const isAtLeast = token.name === 'at least';
      if (isAtLeast ? args.length !== 2 : args.length > 2) {
        throw new FormulaError(
          isAtLeast
            ? 'at least needs two things: at least(Total needed, 100 µL)'
            : `${token.name} takes a number, or a number and what to round to: ${token.name}(Total needed, 5 mL)`
        );
      }
      return { kind: 'call', name: token.name, args };
    }
    if (token.text === '(') {
      const inner = expression();
      expect(')');
      return { kind: 'group', inner };
    }
    throw new FormulaError(`Unexpected '${tokenText(token)}'`);
  };

  if (!tokens.length) throw new FormulaError('Empty formula');
  const tree = expression();
  if (index < tokens.length) throw new FormulaError(`Unexpected '${tokenText(tokens[index])}'`);
  return tree;
}

export const parseFormula = (source: string, names: readonly string[]): FormulaNode =>
  parseTokens(tokenize(source, names));

export const formulaNameReferences = (source: string, names: readonly string[]): NameReference[] =>
  tokenize(source, names).flatMap(token =>
    token.kind === 'name' || token.kind === 'reference' ? [{ name: token.name, id: token.id }] : []
  );

export const withTimesSigns = (source: string, names: readonly string[]): string =>
  tokenize(source, names).reduce(
    (text, { kind, start, end }) =>
      kind === 'op' && /x/i.test(source[start])
        ? `${text.slice(0, start)}${OPERATOR_SYMBOLS['*']}${text.slice(end)}`
        : text,
    source
  );

export const formulaNameSpans = (source: string, names: readonly string[]) =>
  tokenize(source, names).flatMap(({ kind, start, end }) =>
    kind === 'name' ? [{ start, end }] : []
  );

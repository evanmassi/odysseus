import { withGreekLetters, withLatinLetters } from './greekLetters';

const NON_KEY_CHARACTERS = /[^a-z0-9]/g;

export const normalizeMaterialKey = (text: string): string =>
  withLatinLetters(withGreekLetters(text).toLowerCase()).replace(NON_KEY_CHARACTERS, '');

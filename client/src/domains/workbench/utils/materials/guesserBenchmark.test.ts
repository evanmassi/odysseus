import { describe, expect, it } from 'vitest';

import benchmarkTable from './fixtures/guesserBenchmark.tsv?raw';
import { guessMaterial, splitPastedMaterials, type MaterialKnowledge } from './materialGuesser';

const NOTHING_REMEMBERED: MaterialKnowledge = { knownTypes: new Map(), fluors: [] };
const PASTED_TAB = /\\t/g;

interface BenchmarkRow {
  text: string;
  group: string;
  type: string;
  fields: Array<[string, string]>;
}

const benchmarkRows = (): BenchmarkRow[] =>
  benchmarkTable
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map(line => {
      const [text, group, type, fields] = line.split('\t');
      return {
        text: text.replace(PASTED_TAB, '\t'),
        group,
        type,
        fields: fields
          .split(';')
          .filter(Boolean)
          .map(pair => {
            const [key, ...value] = pair.split('=');
            return [key, value.join('=')] as [string, string];
          }),
      };
    });

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9α-ω]/g, '');

const isSameValue = (got: string, wanted: string) =>
  !!got && (squash(got).includes(squash(wanted)) || squash(wanted).includes(squash(got)));

function guessOf(text: string) {
  if (!text.includes('\t')) return guessMaterial(text, NOTHING_REMEMBERED);
  const [row] = splitPastedMaterials(text);
  return guessMaterial(row.text, NOTHING_REMEMBERED, row.context);
}

function benchmarkMisses(): string[] {
  return benchmarkRows().flatMap(row => {
    const guess = guessOf(row.text);
    const shown = row.text.replace(/\t/g, ' | ');
    const typeMiss =
      guess.group === row.group && guess.type === row.type
        ? []
        : [`${shown} → type ${guess.type}, wanted ${row.type}`];
    const fieldMisses = row.fields.flatMap(([key, wanted]) => {
      const got = guess.values[key] ?? '';
      return isSameValue(got, wanted) ? [] : [`${shown} → ${key} "${got}", wanted "${wanted}"`];
    });
    return [...typeMiss, ...fieldMisses];
  });
}

describe('the guesser benchmark', () => {
  it('misses only what it missed before', async () => {
    await expect(`${benchmarkMisses().join('\n')}\n`).toMatchFileSnapshot(
      './fixtures/guesserBenchmark.misses.txt'
    );
  });
});

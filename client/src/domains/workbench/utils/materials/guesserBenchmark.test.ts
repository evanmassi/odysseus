import { describe, expect, it } from 'vitest';

import benchmarkTable from './fixtures/guesserBenchmark.tsv?raw';
import pasteBenchmarkJson from './fixtures/pasteBenchmark.json?raw';
import { guessMaterial, type MaterialKnowledge } from './materialGuesser';
import { splitPastedMaterials } from './pastedMaterials';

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

interface PasteBenchmarkBlock {
  shape: string;
  pasted: string;
  rows: Array<{ type: string; fields: Record<string, string> }>;
}

function pasteBenchmarkMisses(): string[] {
  const blocks = JSON.parse(pasteBenchmarkJson) as PasteBenchmarkBlock[];
  return blocks.flatMap(({ shape, pasted, rows }) => {
    const split = splitPastedMaterials(pasted);
    const countMiss =
      split.length === rows.length
        ? []
        : [`${shape} → ${split.length} rows, wanted ${rows.length}`];
    const rowMisses = split.flatMap((row, at) => {
      const wanted = rows[at];
      if (!wanted) return [];
      const guess = guessMaterial(row.text, NOTHING_REMEMBERED, row.context);
      const typeMiss =
        guess.type === wanted.type
          ? []
          : [`${shape}: ${row.text} → type ${guess.type}, wanted ${wanted.type}`];
      const fieldMisses = Object.entries(wanted.fields).flatMap(([key, value]) => {
        const got = guess.values[key] ?? '';
        return isSameValue(got, value)
          ? []
          : [`${shape}: ${row.text} → ${key} "${got}", wanted "${value}"`];
      });
      return [...typeMiss, ...fieldMisses];
    });
    return [...countMiss, ...rowMisses];
  });
}

describe('the paste benchmark', () => {
  it('misses only what it missed before', async () => {
    await expect(`${pasteBenchmarkMisses().join('\n')}\n`).toMatchFileSnapshot(
      './fixtures/pasteBenchmark.misses.txt'
    );
  });
});

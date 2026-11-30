import { normalizeMaterialKey } from '@odysseus/shared-schemas';

export const REFERENCE_LISTS = ['cellosaurus', 'chebi', 'hgnc', 'mgi'] as const;

export type ReferenceList = (typeof REFERENCE_LISTS)[number];

export interface ReferenceEntry {
  id: string;
  name: string;
  facts: Record<string, string>;
}

export interface ReferenceMatch extends ReferenceEntry {
  key: string;
  list: ReferenceList;
}

export interface ParsedReferenceEntry extends ReferenceEntry {
  keys: string[];
}

const ENTRY_COLUMNS = ['id', 'name', 'synonyms'];

export function parseReferenceList(tsv: string): ParsedReferenceEntry[] {
  const [header, ...lines] = tsv.split('\n').filter(Boolean);
  const factColumns = header.split('\t').slice(ENTRY_COLUMNS.length);
  return lines.map(line => {
    const [id, name, synonyms = '', ...facts] = line.split('\t');
    return {
      id,
      name,
      keys: [...new Set([name, ...synonyms.split('|')].map(normalizeMaterialKey).filter(Boolean))],
      facts: Object.fromEntries(
        factColumns.flatMap((column, at) => (facts[at] ? [[column, facts[at]]] : []))
      ),
    };
  });
}

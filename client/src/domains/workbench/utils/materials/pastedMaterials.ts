import { fieldKey, isMaterialFieldKey } from './materialCatalog';
import { KEY_RESOURCES_HEADER_ROW, KEY_RESOURCES_HEADINGS } from './materialGuessRules';
import { isPlaceholder } from './materialItems';

import type { MaterialGuessContext } from './materialGuesser';

type TableHeading = Pick<MaterialGuessContext, 'groupHint' | 'typeHint'>;

export interface PastedMaterialRow {
  text: string;
  context: MaterialGuessContext;
}

type ColumnRole = 'name' | 'conjugate' | 'vendor' | 'identifier' | 'catalog' | 'rrid' | 'lot';
type Column = ColumnRole | { header: string } | undefined;

const LINE_BREAK = /\r?\n/;
const LIST_BULLET = /^\s*(\d+[.)]|[-•*·–])\s+/;
const TRAILING_COLON_OR_TAB = /[:\t]+$/;
const TAB = '\t';
const TAB_RUN = /\t+/;
const SHORTEST_HEADER = 2;
const LINK_ONLY = /^(https?:\/\/|www\.)\S+(\s+\(\S+\))?$/i;

const COLUMN_NAMES: Record<ColumnRole, RegExp> = {
  name: /^(name|items?|descriptions?|products?|product name|materials?|reagents?|reagent name|reagent or resource|resource)$/i,
  conjugate: /^(conjugates?|fluors?|fluorochromes?|fluorophores?|labels?)$/i,
  vendor: /^(vendors?|suppliers?|manufacturers?|source|company|brand|mfr\.?|mfg\.?)$/i,
  identifier: /^(identifiers?|ids?)$/i,
  catalog:
    /^(cat(alog)?\.?\s*(#|no\.?|number)?|(product|part|item|ref(erence)?)\s*(#|no\.?|number|code)|sku)$/i,
  rrid: /^rrids?$/i,
  lot: /^(lot|batch)\s*(#|no\.?|number)?$/i,
};

const COLUMN_ROLES = Object.keys(COLUMN_NAMES) as ColumnRole[];
const POSITIONAL_COLUMNS: readonly Column[] = ['name', 'vendor', 'identifier'];

const IDENTIFIER_LABELS: Record<'catalog' | 'rrid' | 'lot', (value: string) => string> = {
  catalog: value => `Cat# ${value}`,
  rrid: value => (/^rrid/i.test(value) ? value : `RRID: ${value}`),
  lot: value => `Lot ${value}`,
};

const cellText = (cell: string) => (isPlaceholder(cell) ? '' : cell.trim());

function withContinuation(row: PastedMaterialRow, link: string): PastedMaterialRow {
  const identifier = [row.context.identifier, link].filter(Boolean).join(' ');
  return { ...row, context: { ...row.context, identifier } };
}

function headerColumns(cells: readonly string[]): Column[] | undefined {
  const columns: Column[] = cells.map(
    cell =>
      COLUMN_ROLES.find(role => COLUMN_NAMES[role].test(cell)) ??
      (isMaterialFieldKey(fieldKey(cell)) ? { header: cell } : undefined)
  );
  if (columns.filter(Boolean).length < SHORTEST_HEADER) return undefined;
  if (columns.includes('name')) return columns;
  const unnamed = columns.indexOf(undefined);
  return columns.map((column, at) => (at === Math.max(unnamed, 0) ? 'name' : column));
}

function rowFrom(
  cells: readonly string[],
  columns: readonly Column[],
  heading: TableHeading
): PastedMaterialRow | undefined {
  const cellsOf = (role: ColumnRole) =>
    columns.flatMap((column, at) => (column === role && cells[at] ? [cells[at]] : []));
  const [name] = cellsOf('name');
  if (!name) return undefined;
  const identifier = [
    ...cellsOf('identifier'),
    ...(['catalog', 'rrid', 'lot'] as const).flatMap(role =>
      cellsOf(role).map(IDENTIFIER_LABELS[role])
    ),
  ].join('; ');
  const pastedColumns = columns.flatMap((column, at) =>
    typeof column === 'object' && cells[at] ? [[column.header, cells[at]] as const] : []
  );
  return {
    text: [
      name,
      ...cellsOf('conjugate').filter(
        conjugate => !name.toLowerCase().includes(conjugate.toLowerCase())
      ),
    ].join(' '),
    context: {
      ...heading,
      vendor: cellsOf('vendor')[0],
      identifier: identifier || undefined,
      ...(pastedColumns.length > 0 && { columns: pastedColumns }),
    },
  };
}

export function splitPastedMaterials(text: string): PastedMaterialRow[] {
  const rows: PastedMaterialRow[] = [];
  let heading: TableHeading = {};
  let columns: readonly Column[] = POSITIONAL_COLUMNS;
  for (const line of text.split(LINE_BREAK)) {
    const unbulleted = line.replace(LIST_BULLET, '');
    const row = unbulleted.trim();
    if (!row) continue;
    const tabCells = unbulleted.split(TAB).map(cellText);
    const header = tabCells.filter(Boolean).length > 1 ? headerColumns(tabCells) : undefined;
    if (header) {
      columns = header;
      continue;
    }
    if (KEY_RESOURCES_HEADER_ROW.test(row)) continue;
    const headingText = row.replace(TRAILING_COLON_OR_TAB, '').trim();
    const headingRule = KEY_RESOURCES_HEADINGS.find(({ pattern }) => pattern.test(headingText));
    if (headingRule) {
      heading = { groupHint: headingRule.group, typeHint: headingRule.type };
      continue;
    }
    if (LINK_ONLY.test(row) && rows.length) {
      rows[rows.length - 1] = withContinuation(rows[rows.length - 1], row);
      continue;
    }
    const cells = columns === POSITIONAL_COLUMNS ? row.split(TAB_RUN).map(cellText) : tabCells;
    const pasted = rowFrom(cells, columns, heading);
    if (pasted) rows.push(pasted);
  }
  return rows;
}

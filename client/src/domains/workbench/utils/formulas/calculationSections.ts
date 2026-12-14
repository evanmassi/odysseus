import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { displayNameOf, findMaterial } from '../materials/materialLookup';
import { GENERAL } from '../values/valueNames';

import { type CalculationName, type SolvedBoard, type WorkedOutGroup } from './boardCalculation';
import { calculationMaterial, nameWithinOwner } from './formulaScopes';

import type { CardTarget } from '../cards/createCard';
import type { MaterialItem, ProtocolCalculations } from '@odysseus/shared-schemas';

interface WorkedOutTable {
  columns: string[];
  rows: Array<{
    key: string;
    label: string;
    note: string;
    isTotal: boolean;
    lines: Array<CalculationName | undefined>;
  }>;
}

interface WorkedOutView {
  group: WorkedOutGroup;
  lines: CalculationName[];
  table?: WorkedOutTable;
}

export interface CalculationSection {
  key: string;
  material: MaterialItem | undefined;
  owner: string;
  title: string;
  items: ProtocolCalculations['items'];
  groups: WorkedOutView[];
}

export function sectionKeyOf(
  name: string,
  workedOut: WorkedOutGroup | undefined,
  materials: readonly MaterialItem[]
): string {
  if (!workedOut) return calculationMaterial(name, materials)?.id ?? GENERAL;
  return (
    findMaterial(materials, workedOut.subject)?.id ??
    `subject:${normalizeMaterialKey(workedOut.subject)}`
  );
}

export function calculationSections(
  calculations: ProtocolCalculations,
  materials: readonly MaterialItem[],
  board: SolvedBoard,
  assaySetupTitle: string
): CalculationSection[] {
  const sections = new Map<string, CalculationSection>([
    [
      GENERAL,
      {
        key: GENERAL,
        material: undefined,
        owner: '',
        title: assaySetupTitle,
        items: [],
        groups: [],
      },
    ],
    ...materials.map((material): [string, CalculationSection] => [
      material.id,
      {
        key: material.id,
        material,
        owner: material.name.trim(),
        title: displayNameOf(material),
        items: [],
        groups: [],
      },
    ]),
  ]);
  for (const item of calculations.items) {
    (sections.get(item.materialId ?? GENERAL) ?? sections.get(GENERAL))?.items.push(item);
  }
  const worked = [...board.names.values()].filter(
    (entry): entry is CalculationName & { workedOut: WorkedOutGroup } =>
      entry.kind === 'calculation' && !!entry.workedOut
  );
  for (const line of worked) {
    const key = sectionKeyOf(line.name, line.workedOut, materials);
    const section = sections.get(key) ?? {
      key,
      material: undefined,
      owner: line.workedOut.subject,
      title: line.workedOut.subject,
      items: [],
      groups: [],
    };
    sections.set(key, section);
    const view = section.groups.find(candidate => candidate.group.key === line.workedOut.key);
    if (view) view.lines.push(line);
    else section.groups.push({ group: line.workedOut, lines: [line] });
  }
  return [...sections.values()].filter(
    section => section.key === GENERAL || section.items.length || section.groups.length
  );
}

interface MissingNote {
  message: string;
  subjects: string[];
}

interface CalculationTableRow {
  key: string;
  label: string;
  subject: string;
  lines: CalculationName[];
}

interface CalculationTable {
  key: string;
  title: string;
  settings: CardTarget;
  columns: string[];
  rows: CalculationTableRow[];
}

export type CalculationPart =
  | { kind: 'section'; section: CalculationSection }
  | { kind: 'table'; table: CalculationTable };

interface CalculationLayout {
  parts: CalculationPart[];
  missing: MissingNote[];
}

function withItsTable(view: WorkedOutView): WorkedOutView {
  const columns = [...new Set(view.lines.flatMap(line => line.tableCell?.column ?? []))];
  if (!columns.length) return view;
  const rows = new Map<string, WorkedOutTable['rows'][number]>();
  for (const line of view.lines) {
    if (!line.tableCell) continue;
    const {
      row: key,
      rowLabel: label,
      rowNote: note = '',
      isTotal = false,
      column,
    } = line.tableCell;
    const row = rows.get(key) ?? {
      key,
      label,
      note,
      isTotal,
      lines: columns.map(() => undefined),
    };
    rows.set(key, row);
    row.lines[columns.indexOf(column)] = line;
  }
  return {
    ...view,
    lines: view.lines.filter(line => !line.tableCell),
    table: { columns, rows: [...rows.values()] },
  };
}

const shownLines = (view: WorkedOutView) => view.lines.filter(line => !line.isIntermediate);

const isRowLike = (view: WorkedOutView) => !view.table && shownLines(view).length > 0;

const tableSignature = (view: WorkedOutView) =>
  [
    view.group.title,
    ...shownLines(view).map(line => nameWithinOwner(line.name, view.group.subject)),
  ].join('\n');

export function calculationLayout(
  sections: readonly CalculationSection[],
  board: SolvedBoard
): CalculationLayout {
  const missing = new Map<string, Set<string>>();
  const waiting = new Map<string, Set<string>>();
  const note = (notes: Map<string, Set<string>>, message: string, subject: string) =>
    notes.set(message, (notes.get(message) ?? new Set<string>()).add(subject));
  const solved = sections.map(section => ({
    ...section,
    groups: section.groups.flatMap(view => {
      const lines = view.lines.filter(line => {
        const result = board.results.get(line.id);
        if (result?.status === 'ok') return true;
        if (result?.status === 'error' && result.isWaiting) {
          note(waiting, result.message, section.title);
        } else if (result) note(missing, result.message, section.title);
        return false;
      });
      return lines.length ? [withItsTable({ ...view, lines })] : [];
    }),
  }));

  const signatureCounts = new Map<string, number>();
  for (const view of solved.flatMap(section => section.groups)) {
    if (!isRowLike(view)) continue;
    const signature = tableSignature(view);
    signatureCounts.set(signature, (signatureCounts.get(signature) ?? 0) + 1);
  }
  const isTabled = (view: WorkedOutView) =>
    isRowLike(view) && (signatureCounts.get(tableSignature(view)) ?? 0) > 1;

  const tables = new Map<string, CalculationTable>();
  const parts: CalculationPart[] = [];
  for (const section of solved) {
    for (const view of section.groups.filter(isTabled)) {
      const signature = tableSignature(view);
      let table = tables.get(signature);
      if (!table) {
        table = {
          key: `table:${view.group.key}`,
          title: view.group.title,
          settings: view.group.settings,
          columns: shownLines(view).map(line => nameWithinOwner(line.name, view.group.subject)),
          rows: [],
        };
        tables.set(signature, table);
        parts.push({ kind: 'table', table });
      }
      table.rows.push({
        key: `${section.key}/${view.group.key}`,
        label: section.title,
        subject: view.group.subject,
        lines: view.lines,
      });
    }
    const groups = section.groups.filter(view => !isTabled(view));
    if (section.items.length || groups.length)
      parts.push({ kind: 'section', section: { ...section, groups } });
  }

  const explained = new Set([...missing.values()].flatMap(subjects => [...subjects]));
  for (const [message, subjects] of waiting) {
    for (const subject of subjects) if (!explained.has(subject)) note(missing, message, subject);
  }
  return {
    parts,
    missing: [...missing].map(([message, subjects]) => ({ message, subjects: [...subjects] })),
  };
}

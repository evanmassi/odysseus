import { stepLabels } from '../steps/stepNumbering';

import { findReferenced, type SolvedBoard } from './boardCalculation';
import { formulaNameReferences } from './formulaParser';
import { referenceParts, type NameReference } from './nameReferences';

import type { Protocol } from '@odysseus/shared-schemas';

export interface NameUsage {
  steps: string[];
  calculationCount: number;
  noteCount: number;
}

export function nameUsage(
  protocol: Protocol,
  board: SolvedBoard,
  ids: readonly string[]
): Map<string, NameUsage> {
  const wanted = new Set(ids);
  const ownerOf = (reference: NameReference) => {
    const entry = findReferenced(board, reference);
    if (!entry) return undefined;
    return wanted.has(entry.id) ? entry.id : entry.id.split(':')[0];
  };
  const usage = new Map(
    ids.map(id => [id, { steps: [] as string[], calculationCount: 0, noteCount: 0 }])
  );
  const labels = stepLabels(protocol.pages);
  for (const page of protocol.pages) {
    for (const step of page.steps) {
      if (step.kind !== 'step') continue;
      for (const part of referenceParts(step.text)) {
        const use = part.kind === 'reference' ? usage.get(ownerOf(part) ?? '') : undefined;
        const label = labels.get(step.id) ?? '';
        if (use && !use.steps.includes(label)) use.steps.push(label);
      }
    }
  }
  for (const note of protocol.notes) {
    const owners = new Set(
      note.body.flatMap(part =>
        part.runs.flatMap(run => (run.kind === 'reference' ? (ownerOf(run) ?? []) : []))
      )
    );
    for (const owner of owners) {
      const use = usage.get(owner);
      if (use) use.noteCount += 1;
    }
  }
  const names = [...board.names.values()].map(entry => entry.name);
  const typedExprs = protocol.calculations.items.map(calculation => calculation.formula);
  const generatedExprs = [...board.names.values()].flatMap(entry =>
    entry.kind === 'calculation' && entry.workedOut ? [entry.formula] : []
  );
  for (const expr of [...typedExprs, ...generatedExprs]) {
    const owners = new Set(formulaNameReferences(expr, names).flatMap(ref => ownerOf(ref) ?? []));
    for (const owner of owners) {
      const use = usage.get(owner);
      if (use) use.calculationCount += 1;
    }
  }
  return usage;
}

export function usageSummary({ steps, calculationCount, noteCount }: NameUsage): string {
  const parts: string[] = [];
  if (steps.length) parts.push(`${steps.length === 1 ? 'Step' : 'Steps'} ${steps.join(', ')}`);
  if (calculationCount)
    parts.push(`${calculationCount} calculation${calculationCount === 1 ? '' : 's'}`);
  if (noteCount) parts.push(`${noteCount} note${noteCount === 1 ? '' : 's'}`);
  return parts.join(' · ');
}

export const usageTitle = (usage: string): string =>
  usage ? `Used in ${usage}` : 'Not used in any step or calculation';

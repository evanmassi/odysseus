import { defaultCardTitle } from '../cards/cardTypes';
import { diluentChoice, runDiluents } from '../dilutions/dilutionDiluents';
import { dilutionRuns, firstRuns, isDilutionRun } from '../dilutions/dilutionRuns';
import { SERIES_FIELDS } from '../dilutions/seriesNumbers';
import { recipesUsing } from '../materials/materialRecipe';
import { linkOwner } from '../materials/plateLinks';
import { materialWellCounts } from '../plateMap/plateMapNames';
import { inheritedSeriesValue, ownSeriesValue } from '../plateMap/seriesValues';
import { plateStains } from '../plateMap/stainSide';
import { stepLabels } from '../steps/stepNumbering';

import { findReferenced, type SolvedBoard } from './boardCalculation';
import { formulaNameReferences } from './formulaParser';
import { readReference, referenceParts, type NameReference } from './nameReferences';

import type { Protocol } from '@odysseus/shared-schemas';

interface NameUsage {
  plateWellCount: number;
  detectors: string[];
  stains: string[];
  buffers: string[];
  steps: string[];
  calculationCount: number;
  noteCount: number;
  dilutionCount: number;
  recipes: string[];
  hasValuesRow: boolean;
}

const unusedName = (): NameUsage => ({
  plateWellCount: 0,
  detectors: [],
  stains: [],
  buffers: [],
  steps: [],
  calculationCount: 0,
  noteCount: 0,
  dilutionCount: 0,
  recipes: [],
  hasValuesRow: false,
});

const addOnce = (list: string[], entry: string) => {
  if (!list.includes(entry)) list.push(entry);
};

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
  const quotedOwnerOf = (text: string) => {
    const reference = readReference(text);
    const entry = findReferenced(board, reference);
    return entry?.kind === 'value' || entry?.kind === 'calculation'
      ? ownerOf(reference)
      : undefined;
  };
  const usage = new Map(ids.map(id => [id, unusedName()]));
  const usageOf = (id: string | undefined) => usage.get(id ?? '');

  for (const [material, count] of materialWellCounts(
    protocol.plateMaps,
    protocol.materials.items
  )) {
    const use = usageOf(material.id);
    if (use) use.plateWellCount = count;
  }
  const stainNames = new Map(
    plateStains(protocol.flowCytometryPanels).map(stain => [stain.id, stain.name])
  );
  for (const panel of protocol.flowCytometryPanels) {
    const panelTitle = panel.title.trim() || defaultCardTitle('flowCytometryPanel');
    for (const marker of panel.markers) {
      for (const materialId of [marker.materialId, marker.secondary?.materialId]) {
        const use = usageOf(materialId);
        if (use) addOnce(use.detectors, marker.detectorId);
      }
    }
    for (const stain of panel.stains) {
      for (const extra of stain.plus) {
        const use = usageOf(extra.materialId);
        if (use) addOnce(use.stains, stainNames.get(stain.id) ?? '');
      }
    }
    for (const bufferId of [
      panel.buffer,
      ...panel.stains.flatMap(stain => Object.values(stain.buffers ?? {})),
    ]) {
      const use = usageOf(bufferId);
      if (use) addOnce(use.buffers, panelTitle);
    }
  }

  const labels = stepLabels(protocol.pages);
  for (const page of protocol.pages) {
    for (const step of page.steps) {
      if (step.kind !== 'step') continue;
      for (const part of referenceParts(step.text)) {
        const use = part.kind === 'reference' ? usageOf(ownerOf(part)) : undefined;
        if (use) addOnce(use.steps, labels.get(step.id) ?? '');
      }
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
      const use = usageOf(owner);
      if (use) use.calculationCount += 1;
    }
  }
  for (const note of protocol.notes) {
    const owners = new Set(
      note.body.flatMap(part =>
        part.runs.flatMap(run => (run.kind === 'reference' ? (ownerOf(run) ?? []) : []))
      )
    );
    for (const owner of owners) {
      const use = usageOf(owner);
      if (use) use.noteCount += 1;
    }
  }
  const runs = dilutionRuns(protocol);
  const diluents = runDiluents(
    runs.filter(run => isDilutionRun(run, board)),
    protocol.diluent
  );
  const firstByOwner = firstRuns(protocol, runs);
  for (const run of runs) {
    const diluent = diluents.get(run.key);
    const owner = linkOwner(protocol, run, run.subject);
    const valuesRead = SERIES_FIELDS.map(field =>
      run.series[field]?.trim()
        ? firstByOwner.get(owner) === run && ownSeriesValue(board.kinds, owner, run.series, field)
        : inheritedSeriesValue(board.kinds, run.series, field)
    );
    const owners = new Set([
      ...(run.links ?? []).map(link => link.materialId),
      run.series.materialId,
      diluent && diluentChoice(protocol, diluent).material?.id,
      quotedOwnerOf(run.series.top),
      quotedOwnerOf(run.series.dilutionFactor),
      ...valuesRead.map(entry => (entry ? entry.id : undefined)),
    ]);
    for (const owner of owners) {
      const use = usageOf(owner);
      if (use) use.dilutionCount += 1;
    }
  }
  for (const [materialId, recipes] of recipesUsing(protocol.materials.items)) {
    const use = usageOf(materialId);
    if (use) for (const recipe of recipes) addOnce(use.recipes, recipe);
  }
  for (const row of protocol.values.rows) {
    const use = 'materialId' in row ? usageOf(row.materialId) : undefined;
    if (use) use.hasValuesRow = true;
  }
  return usage;
}

const counted = (count: number, noun: string) =>
  count ? `${count} ${noun}${count === 1 ? '' : 's'}` : '';

const listed = (one: string, many: string, entries: readonly string[]) =>
  entries.length ? `${entries.length === 1 ? one : many}: ${entries.join(', ')}` : '';

export function usageSummary(usage: NameUsage): string {
  const { plateWellCount, steps } = usage;
  return [
    plateWellCount ? `Plate: ${plateWellCount} ${plateWellCount === 1 ? 'well' : 'wells'}` : '',
    listed('Detector', 'Detectors', usage.detectors),
    listed('Stain', 'Stains', usage.stains),
    usage.buffers.length ? `Buffer: ${usage.buffers.join(', ')}` : '',
    steps.length ? `${steps.length === 1 ? 'Step' : 'Steps'} ${steps.join(', ')}` : '',
    counted(usage.calculationCount, 'calculation'),
    counted(usage.noteCount, 'note'),
    counted(usage.dilutionCount, 'dilution'),
    listed('Recipe', 'Recipes', usage.recipes),
    usage.hasValuesRow ? 'Values row' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export const usageTitle = (usage: string): string =>
  usage ? `Used in ${usage}` : 'Not used in any step or calculation';

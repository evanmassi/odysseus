import { dilutionRuns } from '../dilutions/dilutionRuns';
import { linkPlateNames } from '../materials/renameFollowing';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { findReferenced, type BoardName, type SolvedBoard } from './boardCalculation';
import { linkedReference, namesInFull } from './formulaScopes';
import { readReference, referenceParts, referenceText } from './nameReferences';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

type NameKind = BoardName['kind'];

const NUMBER_KINDS: readonly NameKind[] = ['value', 'calculation'];
const MATERIAL_KINDS: readonly NameKind[] = ['item'];

function linkedWhole(text: string, board: SolvedBoard, kinds: readonly NameKind[]): string {
  const entry = findReferenced(board, readReference(text));
  return entry && kinds.includes(entry.kind)
    ? referenceText({ name: entry.name, id: entry.id })
    : text;
}

const linkedStep = (text: string, board: SolvedBoard): string =>
  referenceParts(text)
    .map(part => (part.kind === 'text' ? part.text : referenceText(linkedReference(board, part))))
    .join('');

const linkedFormula = (
  formula: string,
  board: SolvedBoard,
  material: MaterialItem | undefined
): string =>
  referenceParts(formula)
    .map(part =>
      part.kind === 'text'
        ? namesInFull(part.text, board, material)
        : referenceText(linkedReference(board, part))
    )
    .join('');

function keepMaterialName(draft: Protocol, owner: { materialId?: string; materialName?: string }) {
  const material = draft.materials.items.find(item => item.id === owner.materialId);
  if (material) owner.materialName = material.name.trim();
}

export function linkReferences(draft: Protocol, board: SolvedBoard): void {
  linkPlateNames(draft);
  keepRecognizedTerms(draft);
  for (const item of draft.calculations.items) {
    const material = draft.materials.items.find(candidate => candidate.id === item.materialId);
    item.formula = linkedFormula(item.formula, board, material);
    keepMaterialName(draft, item);
  }
  for (const valueRow of draft.values.rows) {
    if ('materialId' in valueRow) keepMaterialName(draft, valueRow);
  }
  for (const page of draft.pages) {
    for (const step of page.steps) step.text = linkedStep(step.text, board);
  }
  for (const run of draft.notes.flatMap(note => note.body.flatMap(part => part.runs))) {
    if (run.kind === 'reference') Object.assign(run, linkedReference(board, run));
  }
  for (const series of Object.values(draft.series)) {
    if (series.prep?.diluent)
      series.prep.diluent = linkedWhole(series.prep.diluent, board, MATERIAL_KINDS);
    if (!('top' in series)) continue;
    series.top = linkedWhole(series.top, board, NUMBER_KINDS);
    series.dilutionFactor = linkedWhole(series.dilutionFactor, board, NUMBER_KINDS);
    if (readReference(series.top).id !== undefined) series.unit = '';
  }
  draft.diluent = linkedWhole(draft.diluent, board, MATERIAL_KINDS);
  linkSeriesMaterials(draft);
}

function linkSeriesMaterials(draft: Protocol): void {
  for (const run of dilutionRuns(draft)) {
    const [link, ...others] = run.members.length ? (run.links ?? []) : [];
    if (!link || others.length) continue;
    for (const seriesId of run.seriesIds) {
      const series = draft.series[seriesId];
      if (series && 'top' in series && series.materialId !== link.materialId) {
        series.materialId = link.materialId;
      }
    }
  }
}

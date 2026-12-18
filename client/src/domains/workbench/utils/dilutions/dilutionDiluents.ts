import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { calculationAnswerText } from '../formulas/nameDisplay';
import { readReference } from '../formulas/nameReferences';
import { materialNamed } from '../materials/materialLookup';

import { dilutionRuns, isDilutionRun, type DilutionRun } from './dilutionRuns';
import { singleDilutions } from './singleDilutions';

import type { SolvedBoard } from '../formulas/boardCalculation';
import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

export interface DiluentUse {
  materialId: string;
  need: string;
}

export const ownDiluent = (run: DilutionRun): string => run.series.prep?.diluent ?? '';

export const runDiluents = (
  runs: readonly DilutionRun[],
  protocolDiluent: string
): Map<string, string> =>
  new Map(runs.map(run => [run.key, ownDiluent(run).trim() || protocolDiluent.trim()]));

export interface DiluentChoice {
  key: string;
  name: string;
  material: MaterialItem | undefined;
}

export function diluentChoice(protocol: Pick<Protocol, 'materials'>, saved: string): DiluentChoice {
  const { name, id } = readReference(saved);
  const material =
    protocol.materials.items.find(item => item.id === id) ?? materialNamed(protocol, name);
  return { key: material?.id ?? normalizeMaterialKey(name), name, material };
}

export const diluentNeedId = (choice: DiluentChoice): string => `dilutions:diluent:${choice.key}`;

function needText(board: SolvedBoard, choice: DiluentChoice): string {
  const id = diluentNeedId(choice);
  const result = board.results.get(id);
  return result?.status === 'ok'
    ? calculationAnswerText(result, board.ids.get(id)?.name ?? '')
    : '';
}

export function diluentUses(
  protocol: Pick<Protocol, 'diluent' | 'materials' | 'plateMaps' | 'series'>,
  board: SolvedBoard
): DiluentUse[] {
  const runs = dilutionRuns(protocol).filter(run => isDilutionRun(run, board));
  const diluents = [
    ...runDiluents(runs, protocol.diluent).values(),
    ...(singleDilutions(protocol).length ? [protocol.diluent.trim()] : []),
  ];
  const byMaterial = new Map<string, DiluentUse>();
  for (const diluent of diluents) {
    const choice = diluent ? diluentChoice(protocol, diluent) : undefined;
    const material = choice?.material;
    if (!choice || !material || byMaterial.has(material.id)) continue;
    byMaterial.set(material.id, { materialId: material.id, need: needText(board, choice) });
  }
  return [...byMaterial.values()];
}

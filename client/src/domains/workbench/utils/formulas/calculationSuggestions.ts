import {
  CELLS_PER_WELL,
  EXTRA,
  LIVE_CELL_CONCENTRATION,
  MASS_PER_WELL,
  TOTAL_NEEDED,
  TOTAL_VOLUME_NEEDED,
  VOLUME_PER_WELL,
  WELLS,
  WELLS_USED,
  type Term,
} from '../terms/termList';
import { findTerm, findTermOn, sampleNounsOf } from '../terms/termLookup';
import { GENERAL, joinValueName } from '../values/valueNames';

import { nameKey, type SolvedBoard } from './boardCalculation';

import type { MaterialItem } from '@odysseus/shared-schemas';

export interface CalculationSuggestion {
  label: string;
  name: string;
  formula: string;
}

export function calculationSuggestions(
  board: SolvedBoard,
  material: MaterialItem | undefined
): CalculationSuggestion[] {
  if (!material) return [];
  const has = (name: string) => board.names.has(nameKey(name));
  const own = (label: string) => joinValueName(material.name.trim(), label);
  const owner = material.id;
  const find = (term: Term, owners: readonly string[]) => findTerm(board.kinds, term, owners)?.name;
  const needed = find(TOTAL_NEEDED, [owner]);
  const extra = find(EXTRA, [owner, GENERAL]);
  const nouns = sampleNounsOf(board.kinds, [owner]);
  const isSplit = nouns.length > 1;
  const placements = (isSplit ? nouns : [nouns[0]]).map(noun => {
    const inIt = (term: Term) =>
      (noun && isSplit
        ? findTermOn(board.kinds, term, [owner], noun)
        : findTerm(board.kinds, term, [owner], noun)
      )?.name;
    const cells = inIt(CELLS_PER_WELL);
    const volume = inIt(VOLUME_PER_WELL);
    return {
      wells: inIt(WELLS) ?? (isSplit ? undefined : find(WELLS_USED, [GENERAL])),
      cells,
      volume,
      amount: cells ?? inIt(MASS_PER_WELL) ?? volume,
    };
  });
  const summed = (terms: string[]) => {
    const sum = terms.join(' + ');
    if (!extra) return sum;
    return `${isSplit ? `(${sum})` : sum} × (1 + ${extra})`;
  };
  const hasCells = placements.every(placement => placement.cells);
  const liveConcentration = find(LIVE_CELL_CONCENTRATION, [owner]);
  const recipes = [
    {
      label: TOTAL_NEEDED.word,
      name: own(TOTAL_NEEDED.word),
      isReady: placements.every(({ amount, wells }) => amount && wells) && !needed,
      formula: summed(placements.map(({ amount, wells }) => `${amount} × ${wells}`)),
    },
    {
      label: 'To take',
      name: own('To take'),
      isReady: hasCells && !!needed && !!liveConcentration,
      formula: `${needed} ÷ ${liveConcentration}`,
    },
    {
      label: TOTAL_VOLUME_NEEDED.word,
      name: own(TOTAL_VOLUME_NEEDED.word),
      isReady:
        hasCells &&
        placements.every(({ volume, wells }) => volume && wells) &&
        !find(TOTAL_VOLUME_NEEDED, [owner]),
      formula: summed(placements.map(({ volume, wells }) => `${wells} × ${volume}`)),
    },
  ];
  return recipes
    .filter(recipe => recipe.isReady && !has(recipe.name))
    .map(({ label, name, formula }) => ({ label, name, formula }));
}

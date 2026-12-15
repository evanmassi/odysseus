import { useContext } from 'react';

import { controlAt } from '../../../../utils/plateMap/plateControls';
import {
  stainedElsewhereRows,
  stainSideTooltipRows,
  wellTooltipRows,
  type WellTooltipRow,
} from '../../../../utils/plateMap/wellTooltip';

import { WellTooltipSourceContext, type WellTooltipSource } from './wellTooltipSource';
import { wellTooltipTable } from './wellTooltipTable';

interface WorkbenchWellTooltipProps {
  wellKey: string;
  heading: string;
}

function rowsFor(source: WellTooltipSource, key: string): WellTooltipRow[] {
  const { card, seriesById, controls, sheet, layers, board, instanceSummaries, stains } = source;
  if (card.side === 'stain') {
    return stainSideTooltipRows(card, seriesById, sheet, key, layers, board, instanceSummaries);
  }
  const control = controlAt(controls, card, key);
  return [
    ...(control ? [{ kind: 'note' as const, text: `Control: ${control.name}` }] : []),
    ...stainedElsewhereRows(card, sheet, key, stainId => stains.get(stainId)?.name),
    ...wellTooltipRows(card, seriesById, key, layers, board, instanceSummaries),
  ];
}

export function WorkbenchWellTooltip({ wellKey, heading }: WorkbenchWellTooltipProps) {
  const source = useContext(WellTooltipSourceContext);
  return wellTooltipTable({ heading, rows: source ? rowsFor(source, wellKey) : [] });
}

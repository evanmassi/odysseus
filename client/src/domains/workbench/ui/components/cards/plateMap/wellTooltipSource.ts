import { createContext } from 'react';

import type { SolvedBoard } from '../../../../utils/formulas/boardCalculation';
import type { InstanceSummaries } from '../../../../utils/materials/materialInstances';
import type { LineLayer } from '../../../../utils/plateMap/plateLayers';
import type { PlateMapSheet } from '../../../../utils/plateMap/plateMapTabs';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type { PlateStain } from '../../../../utils/plateMap/stainSide';
import type { Protocol } from '@odysseus/shared-schemas';

export interface WellTooltipSource {
  card: ShownPlateMap;
  seriesById: Protocol['series'];
  controls: Protocol['controls'];
  sheet: PlateMapSheet;
  layers: readonly LineLayer[];
  board: SolvedBoard;
  instanceSummaries: InstanceSummaries;
  stains: ReadonlyMap<string, PlateStain>;
}

export const WellTooltipSourceContext = createContext<WellTooltipSource | undefined>(undefined);

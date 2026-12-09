import { Plus } from 'lucide-react';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import {
  LABWARE_TABS_NOTE,
  labwareGroups,
  type LabwareType,
} from '../../../../utils/plateMap/labwareCatalog';
import { applyLabware, withLabwareCount } from '../../../../utils/plateMap/plateMapEdits';
import { ADD_ICON } from '../../board/addIconClass';

import { LABWARE_GROUP_HEADING } from './labwareGroupHeadingClass';
import { WorkbenchLabwareAddButton } from './WorkbenchLabwareAddButton';

import type { PlateMap } from '@odysseus/shared-schemas';

interface WorkbenchEmptyPlateMapPanelProps {
  plateMap: PlateMap;
}

export function WorkbenchEmptyPlateMapPanel({ plateMap }: WorkbenchEmptyPlateMapPanelProps) {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const add = (type: LabwareType) =>
    updateProtocol(draft => applyLabware(draft, plateMap.id, withLabwareCount(plateMap, type, 1)));

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-1.5 px-1">
        <p className="flex items-center gap-1.5 font-mono text-label-sm text-muted-foreground">
          <Plus aria-hidden className={`${ADD_ICON} dark:drop-shadow-icon-bloom`} />
          Add labware
        </p>
        <p className="text-caption text-muted-foreground">{LABWARE_TABS_NOTE}</p>
      </div>
      <div className="flex flex-col gap-2">
        {labwareGroups().map(({ group, types }) => (
          <div key={group} className="flex flex-col">
            <span className={LABWARE_GROUP_HEADING}>{group}</span>
            <div className="flex flex-wrap gap-2">
              {types.map(type => (
                <WorkbenchLabwareAddButton key={type} type={type} onAdd={() => add(type)} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

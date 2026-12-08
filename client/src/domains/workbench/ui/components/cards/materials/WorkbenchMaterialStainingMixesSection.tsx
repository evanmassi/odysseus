import { Button, ScrollArea, Tooltip } from '@shared/ui';

import { useShowTarget } from '../../../../hooks/useShowTarget';
import { STAINING_MIXES_TITLE } from '../../../../utils/flowCytometry/flowCytometryMixes';

import {
  HORIZONTAL_SCROLL,
  MATERIAL_ACTIONS_CELL,
  MATERIAL_CELL,
  MATERIAL_MUTED,
  MATERIAL_TABLE,
  materialRowClass,
} from './materialTableStyles';
import { WorkbenchMaterialSection } from './WorkbenchMaterialSection';

import type { StainingMixLine } from '../../../../utils/flowCytometry/flowCytometryMixSheet';

interface WorkbenchMaterialStainingMixesSectionProps {
  lines: readonly StainingMixLine[];
}

export function WorkbenchMaterialStainingMixesSection({
  lines,
}: WorkbenchMaterialStainingMixesSectionProps) {
  const showTarget = useShowTarget();
  return (
    <WorkbenchMaterialSection title={STAINING_MIXES_TITLE} count={lines.length}>
      <ScrollArea options={HORIZONTAL_SCROLL}>
        <table className={MATERIAL_TABLE}>
          <tbody>
            {lines.map((line, index) => (
              <tr key={`${line.panelId}:${line.key}`} className={materialRowClass(index)}>
                <td className={`${MATERIAL_CELL} font-semibold`}>{line.name}</td>
                <td className={`${MATERIAL_CELL} ${line.bufferName ? '' : MATERIAL_MUTED}`}>
                  {line.bufferName || 'No buffer picked'}
                </td>
                <td className={`${MATERIAL_CELL} ${MATERIAL_MUTED} tabular-nums`}>{line.wells}</td>
                <td className={`${MATERIAL_CELL} font-mono tabular-nums`}>
                  {'text' in line.make ? (
                    <span>Make {line.make.text}</span>
                  ) : (
                    <Tooltip content={line.make.problem}>
                      <span className="text-muted-foreground">—</span>
                    </Tooltip>
                  )}
                </td>
                <td className={MATERIAL_ACTIONS_CELL}>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => showTarget({ type: 'flowCytometryPanel', shows: line.panelId })}
                  >
                    Flow cytometry
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </WorkbenchMaterialSection>
  );
}

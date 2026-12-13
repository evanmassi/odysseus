import { useRef, useState } from 'react';

import { withGreekLetters } from '@odysseus/shared-schemas';

import { columnLabel } from '../../../../utils/materials/materialCatalog';
import { capsKeepingGreek } from '../../board/capsKeepingGreek';
import {
  TREE_BRANCH_INDENT,
  WorkbenchTreeRail,
  type TreeRailPlace,
} from '../../board/WorkbenchTreeRail';

import { MATERIAL_PINNED_END } from './materialTableStyles';
import { WorkbenchMaterialAddFieldButton } from './WorkbenchMaterialAddFieldButton';
import { WorkbenchMaterialFieldCell } from './WorkbenchMaterialFieldCell';
import { WorkbenchMaterialFieldSelector } from './WorkbenchMaterialFieldSelector';

import type { MaterialCellEditing } from './useMaterialCellEditing';
import type { KitPartsActions } from './WorkbenchMaterialKitParts';
import type { MaterialRowActions } from './WorkbenchMaterialRow';
import type { RecipeLine } from '../../../../utils/materials/materialRecipe';
import type { FieldDefinition, MaterialItem } from '@odysseus/shared-schemas';

interface WorkbenchMaterialPartFieldsProps {
  part: MaterialItem;
  columns: readonly FieldDefinition[];
  span: number;
  partRail: TreeRailPlace | undefined;
  partRailColor: string | undefined;
  recipe: readonly RecipeLine[];
  hasConjugateConflict: boolean;
  editing: MaterialCellEditing;
  actions: MaterialRowActions;
  kitActions: KitPartsActions;
}

const HEAD_CELL =
  'whitespace-nowrap px-4 py-1 text-left type-label text-label-2xs font-semibold text-muted-foreground first:pl-0';

export function WorkbenchMaterialPartFields({
  part,
  columns,
  span,
  partRail,
  partRailColor,
  recipe,
  hasConjugateConflict,
  editing,
  actions,
  kitActions,
}: WorkbenchMaterialPartFieldsProps) {
  const [fieldQuery, setFieldQuery] = useState<string>();
  const fieldButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <tr>
      <td colSpan={span} className="relative pb-2 pl-10 pr-4">
        {partRail && (
          <WorkbenchTreeRail place={partRail} color={partRailColor} left={-TREE_BRANCH_INDENT} />
        )}
        <div className="relative w-max">
          <WorkbenchMaterialFieldSelector
            isOpen={fieldQuery !== undefined}
            triggerRef={fieldButtonRef}
            choices={fieldQuery === undefined ? [] : kitActions.fieldChoices(part)}
            pinnedKeys={kitActions.pinnedKeys(part.group)}
            query={fieldQuery ?? ''}
            onQueryChange={setFieldQuery}
            onToggle={key => kitActions.toggleField(part.id, key)}
            onTogglePin={key => kitActions.togglePin(part.group, key)}
            onAddCustom={() => {
              const label = withGreekLetters((fieldQuery ?? '').trim());
              if (label) kitActions.addCustomField(part.id, label);
              setFieldQuery('');
            }}
            onClose={() => setFieldQuery(undefined)}
          />
          <table className="border-collapse">
            <thead>
              <tr>
                {columns.map(column => (
                  <th key={column.key} className={HEAD_CELL}>
                    {capsKeepingGreek(columnLabel([part], column))}
                  </th>
                ))}
                <th className={`${HEAD_CELL} ${MATERIAL_PINNED_END}`}>
                  <WorkbenchMaterialAddFieldButton
                    buttonRef={fieldButtonRef}
                    isOpen={fieldQuery !== undefined}
                    onToggle={() => setFieldQuery(fieldQuery === undefined ? '' : undefined)}
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                {columns.map(column => (
                  <WorkbenchMaterialFieldCell
                    key={column.key}
                    item={part}
                    definition={column}
                    recipe={recipe}
                    hasConjugateConflict={hasConjugateConflict}
                    inheritedLot=""
                    editing={editing}
                    actions={actions}
                    onFillDown={() => undefined}
                  />
                ))}
                <td className={MATERIAL_PINNED_END} />
              </tr>
            </tbody>
          </table>
        </div>
      </td>
    </tr>
  );
}

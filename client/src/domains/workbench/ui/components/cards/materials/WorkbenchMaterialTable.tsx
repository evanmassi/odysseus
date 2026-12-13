import { Fragment, useRef } from 'react';

import { ScrollArea, type SelectOption } from '@shared/ui';

import { usePlateSwatches } from '../../../../hooks/usePlateSwatches';
import {
  LOT_FIELD,
  columnLabel,
  materialFields,
} from '../../../../utils/materials/materialCatalog';
import { hasInstances } from '../../../../utils/materials/materialInstances';
import { materialColumns } from '../../../../utils/materials/materialItems';
import { inheritedKitLot } from '../../../../utils/materials/materialKits';
import {
  kitPartLabel,
  missingDefaultParts,
  kitPartPrefix,
} from '../../../../utils/materials/usualKitParts';

import { MATERIAL_TABLE, HORIZONTAL_SCROLL } from './materialTableStyles';
import { WorkbenchMaterialConjugateConflictPanel } from './WorkbenchMaterialConjugateConflictPanel';
import { WorkbenchMaterialFieldSelector } from './WorkbenchMaterialFieldSelector';
import {
  WorkbenchMaterialHeaderRow,
  type MaterialSectionActions,
} from './WorkbenchMaterialHeaderRow';
import {
  WorkbenchMaterialInstanceTable,
  type InstanceTableActions,
} from './WorkbenchMaterialInstanceTable';
import { WorkbenchMaterialKitParts, type KitPartsActions } from './WorkbenchMaterialKitParts';
import { WorkbenchMaterialPartFields } from './WorkbenchMaterialPartFields';
import { WorkbenchMaterialRow, type MaterialRowActions } from './WorkbenchMaterialRow';

import type { MaterialCellEditing } from './useMaterialCellEditing';
import type { DiluentUse } from '../../../../utils/dilutions/dilutionDiluents';
import type { ConjugateConflict } from '../../../../utils/materials/conjugateConflicts';
import type { RecipeLine } from '../../../../utils/materials/materialRecipe';
import type { FieldChoice } from '../../../../utils/materials/materialSectionFields';
import type { TreeRailPlace } from '../../board/WorkbenchTreeRail';
import type { FieldDefinition, LabMemory, MaterialItem } from '@odysseus/shared-schemas';

interface MaterialFieldMenu {
  isOpen: boolean;
  choices: readonly FieldChoice[];
  pinnedKeys: ReadonlySet<string>;
  query: string;
  onQueryChange: (query: string) => void;
  onToggle: (key: string) => void;
  onTogglePin: (key: string) => void;
  onAddCustom: () => void;
  onClose: () => void;
}

export interface KitView {
  foldedIds: ReadonlySet<string>;
  openIds: ReadonlySet<string>;
  openPartIds: ReadonlySet<string>;
  justOpenedId: string | undefined;
}

const NO_TARGETS: readonly SelectOption[] = [];
const NO_PARTS: readonly MaterialItem[] = [];

interface WorkbenchMaterialTableProps {
  instanceTargets: readonly SelectOption[];
  kitTargets: readonly SelectOption[];
  kitParts: ReadonlyMap<string, readonly MaterialItem[]>;
  kitView: KitView;
  kitActions: KitPartsActions;
  group: string;
  items: readonly MaterialItem[];
  columns: readonly FieldDefinition[];
  conflicts: readonly ConjugateConflict[];
  conflictingIds: ReadonlySet<string>;
  customGroups: readonly string[];
  usage: ReadonlyMap<string, string>;
  recipeOf: (item: MaterialItem) => readonly RecipeLine[];
  diluentUses: ReadonlyMap<string, DiluentUse>;
  takenNameIds: ReadonlySet<string>;
  inUseIds: ReadonlySet<string>;
  fresh: { ids: ReadonlySet<string>; stamp: number };
  editing: MaterialCellEditing;
  actions: MaterialRowActions;
  instanceActions: InstanceTableActions;
  memory: LabMemory;
  plateNames: readonly string[];
  openedInstancesId: string | undefined;
  justMovedId: string | undefined;
  fieldMenu: MaterialFieldMenu;
  sectionActions: MaterialSectionActions;
}

export function WorkbenchMaterialTable({
  group,
  items,
  columns,
  conflicts,
  conflictingIds,
  customGroups,
  usage,
  recipeOf,
  diluentUses,
  takenNameIds,
  inUseIds,
  fresh,
  editing,
  actions,
  instanceTargets,
  kitTargets,
  kitParts,
  kitView,
  kitActions,
  instanceActions,
  memory,
  plateNames,
  openedInstancesId,
  justMovedId,
  fieldMenu,
  sectionActions,
}: WorkbenchMaterialTableProps) {
  const fieldButtonRef = useRef<HTMLButtonElement>(null);
  const swatchOf = usePlateSwatches();
  const rowOf = (
    item: MaterialItem,
    index: number,
    previous: MaterialItem | undefined,
    rowColumns: readonly FieldDefinition[],
    part: { rail: TreeRailPlace; kit: MaterialItem } | undefined
  ) => (
    <WorkbenchMaterialRow
      item={item}
      index={index}
      previous={previous}
      columns={rowColumns}
      customGroups={customGroups}
      usage={usage.get(item.id) ?? ''}
      recipe={recipeOf(item)}
      diluentUse={diluentUses.get(item.id)}
      hasConjugateConflict={conflictingIds.has(item.id)}
      isNameTaken={takenNameIds.has(item.id)}
      swatch={swatchOf(item.name)}
      freshStamp={fresh.ids.has(item.id) ? fresh.stamp : undefined}
      isJustMoved={item.id === justMovedId}
      editing={editing}
      actions={actions}
      instanceTargets={part ? NO_TARGETS : instanceTargets}
      kitTargets={part ? NO_TARGETS : kitTargets}
      hasParts={!!kitParts.get(item.id)?.length}
      isInUse={inUseIds.has(item.id)}
      partRail={part?.rail}
      partRailColor={part && swatchOf(part.kit.name)?.color}
      kitPrefix={part ? kitPartPrefix(item.name, kitPartLabel(part.kit)) : ''}
      inheritedLot={part ? inheritedKitLot(item, part.kit) : ''}
      isPartOpen={part ? kitView.openPartIds.has(item.id) : undefined}
    />
  );

  const instancesRow = (
    item: MaterialItem,
    span: number,
    part?: { rail: TreeRailPlace | undefined; kit: MaterialItem }
  ) =>
    hasInstances(item) && (
      <WorkbenchMaterialInstanceTable
        item={item}
        span={span}
        memory={memory}
        plateNames={plateNames}
        isJustOpened={item.id === openedInstancesId}
        justMovedId={item.instances.rows.find(row => row.id === justMovedId)?.id}
        partRail={part?.rail}
        partRailColor={part && swatchOf(part.kit.name)?.color}
        actions={instanceActions}
      />
    );

  const kitPartsRow = (kit: MaterialItem) => {
    const parts = kitParts.get(kit.id) ?? NO_PARTS;
    if (!parts.length && !kitView.openIds.has(kit.id)) return undefined;
    const partColumns = materialFields(kit).filter(field => field.key === LOT_FIELD);
    const partSpan = partColumns.length + 4;
    const partRows = parts.map((part, index) => {
      const isLast = index === parts.length - 1;
      const railBelow = isLast ? undefined : 'passing';
      return (
        <Fragment key={part.id}>
          {rowOf(part, index, parts[index - 1], partColumns, {
            rail: isLast ? 'end' : 'middle',
            kit,
          })}
          {kitView.openPartIds.has(part.id) && (
            <WorkbenchMaterialPartFields
              part={part}
              columns={materialColumns([part]).filter(column => column.key !== LOT_FIELD)}
              span={partSpan}
              partRail={railBelow}
              partRailColor={swatchOf(kit.name)?.color}
              recipe={recipeOf(part)}
              hasConjugateConflict={conflictingIds.has(part.id)}
              editing={editing}
              actions={actions}
              kitActions={kitActions}
            />
          )}
          {instancesRow(part, partSpan, { rail: railBelow, kit })}
        </Fragment>
      );
    });
    return (
      <WorkbenchMaterialKitParts
        kit={kit}
        partCount={parts.length}
        hasRows={partRows.length > 0}
        span={columns.length + 4}
        railColor={swatchOf(kit.name)?.color}
        isFolded={kitView.foldedIds.has(kit.id)}
        isJustOpened={kit.id === kitView.justOpenedId}
        defaults={missingDefaultParts(kit, parts)}
        kitLabel={kitPartLabel(kit)}
        actions={kitActions}
      >
        {partRows}
      </WorkbenchMaterialKitParts>
    );
  };

  const rows = items.map((item, index) => (
    <Fragment key={item.id}>
      {rowOf(item, index, items[index - 1], columns, undefined)}
      {instancesRow(item, columns.length + 4)}
      {kitPartsRow(item)}
    </Fragment>
  ));

  return (
    <>
      <WorkbenchMaterialConjugateConflictPanel conflicts={conflicts} />
      <div className="relative">
        <WorkbenchMaterialFieldSelector
          isOpen={fieldMenu.isOpen}
          triggerRef={fieldButtonRef}
          choices={fieldMenu.choices}
          pinnedKeys={fieldMenu.pinnedKeys}
          query={fieldMenu.query}
          onQueryChange={fieldMenu.onQueryChange}
          onToggle={fieldMenu.onToggle}
          onTogglePin={fieldMenu.onTogglePin}
          onAddCustom={fieldMenu.onAddCustom}
          onClose={fieldMenu.onClose}
        />
        <ScrollArea options={HORIZONTAL_SCROLL}>
          <table className={MATERIAL_TABLE}>
            <WorkbenchMaterialHeaderRow
              group={group}
              columns={columns}
              labels={columns.map(column => columnLabel(items, column))}
              isFieldMenuOpen={fieldMenu.isOpen}
              fieldButtonRef={fieldButtonRef}
              actions={sectionActions}
            />
            <tbody>{rows}</tbody>
          </table>
        </ScrollArea>
      </div>
    </>
  );
}

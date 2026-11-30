import { useRef } from 'react';

import { ScrollArea, type SelectOption } from '@shared/ui';

import { usePlateSwatches } from '../../../../hooks/usePlateSwatches';
import { columnLabel, materialFields } from '../../../../utils/materials/materialCatalog';
import { listWithAnd } from '../../../../utils/materials/materialGuesser';
import { materialColumns } from '../../../../utils/materials/materialItems';
import { inheritedKitLot } from '../../../../utils/materials/materialKits';
import { LOT_FIELD } from '../../../../utils/materials/materialLots';
import {
  kitPartLabel,
  missingDefaultParts,
  nameUnderKit,
} from '../../../../utils/materials/usualKitParts';

import { MATERIAL_TABLE, MATERIAL_WARNING_TEXT, HORIZONTAL_SCROLL } from './materialTableStyles';
import { WorkbenchMaterialDonorTable, type DonorTableActions } from './WorkbenchMaterialDonorTable';
import { WorkbenchMaterialFieldSelector } from './WorkbenchMaterialFieldSelector';
import {
  WorkbenchMaterialHeaderRow,
  type MaterialSectionActions,
} from './WorkbenchMaterialHeaderRow';
import { WorkbenchMaterialKitParts, type KitPartsActions } from './WorkbenchMaterialKitParts';
import { WorkbenchMaterialPartFields } from './WorkbenchMaterialPartFields';
import { WorkbenchMaterialRow, type MaterialRowActions } from './WorkbenchMaterialRow';
import { WorkbenchMaterialUndoRow } from './WorkbenchMaterialUndoRow';

import type { MaterialCellEditing } from './useMaterialCellEditing';
import type { RemovedMaterial } from './useMaterialRemoval';
import type { DiluentUse } from '../../../../utils/dilutions/dilutionDiluents';
import type { NameUsage } from '../../../../utils/formulas/nameUsage';
import type { ConjugateConflict } from '../../../../utils/materials/conjugateConflicts';
import type { RecipeLine } from '../../../../utils/materials/materialRecipe';
import type { FieldChoice } from '../../../../utils/materials/materialSectionFields';
import type { TreeRailPlace } from '../../board/WorkbenchTreeRail';
import type { FieldDefinition, MaterialItem } from '@odysseus/shared-schemas';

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
  donorTargets: readonly SelectOption[];
  kitTargets: readonly SelectOption[];
  kitParts: ReadonlyMap<string, readonly MaterialItem[]>;
  kitView: KitView;
  kitActions: KitPartsActions;
  group: string;
  items: readonly MaterialItem[];
  columns: readonly FieldDefinition[];
  conflicts: readonly ConjugateConflict[];
  customGroups: readonly string[];
  usage: ReadonlyMap<string, NameUsage>;
  recipeOf: (item: MaterialItem) => readonly RecipeLine[];
  recipeUsers: ReadonlyMap<string, readonly string[]>;
  plateWells: ReadonlyMap<string, number>;
  diluentUses: ReadonlyMap<string, DiluentUse>;
  panelDetectors: ReadonlyMap<string, string>;
  takenNameIds: ReadonlySet<string>;
  fresh: { ids: ReadonlySet<string>; stamp: number };
  removed: RemovedMaterial | undefined;
  editing: MaterialCellEditing;
  actions: MaterialRowActions;
  donorActions: DonorTableActions;
  plateNames: readonly string[];
  openedDonorsId: string | undefined;
  fieldMenu: MaterialFieldMenu;
  sectionActions: MaterialSectionActions;
  onUndo: () => void;
}

const conflictNote = ({ color, panel, items }: ConjugateConflict) =>
  `${panel ? `${panel}: ` : ''}${color} is on ${listWithAnd(items.map(item => item.name))}.${
    panel ? '' : ' If they are stained in separate tubes, give them different panels.'
  }`;

export function WorkbenchMaterialTable({
  group,
  items,
  columns,
  conflicts,
  customGroups,
  usage,
  recipeOf,
  recipeUsers,
  plateWells,
  diluentUses,
  panelDetectors,
  takenNameIds,
  fresh,
  removed,
  editing,
  actions,
  donorTargets,
  kitTargets,
  kitParts,
  kitView,
  kitActions,
  donorActions,
  plateNames,
  openedDonorsId,
  fieldMenu,
  sectionActions,
  onUndo,
}: WorkbenchMaterialTableProps) {
  const fieldButtonRef = useRef<HTMLButtonElement>(null);
  const swatchOf = usePlateSwatches();
  const conflictingIds = new Set(
    conflicts.flatMap(conflict => conflict.items.map(item => item.id))
  );
  const rowOf = (
    item: MaterialItem,
    index: number,
    previous: MaterialItem | undefined,
    rowColumns: readonly FieldDefinition[],
    part: { rail: TreeRailPlace; kit: MaterialItem } | undefined
  ) => (
    <WorkbenchMaterialRow
      key={item.id}
      item={item}
      index={index}
      previous={previous}
      columns={rowColumns}
      customGroups={customGroups}
      usage={usage.get(item.id)}
      recipe={recipeOf(item)}
      recipeUsers={recipeUsers.get(item.id) ?? []}
      plateWellCount={plateWells.get(item.id) ?? 0}
      diluentUse={diluentUses.get(item.id)}
      panelDetectors={panelDetectors.get(item.id) ?? ''}
      hasConjugateConflict={conflictingIds.has(item.id)}
      isNameTaken={takenNameIds.has(item.id)}
      swatch={swatchOf(item.name)}
      freshStamp={fresh.ids.has(item.id) ? fresh.stamp : undefined}
      editing={editing}
      actions={actions}
      donorTargets={part ? NO_TARGETS : donorTargets}
      kitTargets={part ? NO_TARGETS : kitTargets}
      hasParts={!!kitParts.get(item.id)?.length}
      partRail={part?.rail}
      partRailColor={part && swatchOf(part.kit.name)?.color}
      shownName={part ? nameUnderKit(item.name, kitPartLabel(part.kit)) : item.name}
      inheritedLot={part ? inheritedKitLot(item, part.kit) : ''}
      isPartOpen={part ? kitView.openPartIds.has(item.id) : undefined}
    />
  );

  const kitPartsRow = (kit: MaterialItem) => {
    const parts = kitParts.get(kit.id) ?? NO_PARTS;
    const removedPart = removed?.item.kitId === kit.id ? removed : undefined;
    if (!parts.length && !removedPart && !kitView.openIds.has(kit.id)) return undefined;
    const partColumns = materialFields(kit).filter(field => field.key === LOT_FIELD);
    const partRows = parts.map((part, index) => [
      rowOf(part, index, parts[index - 1], partColumns, {
        rail: index === parts.length - 1 ? 'end' : 'middle',
        kit,
      }),
      kitView.openPartIds.has(part.id) && (
        <WorkbenchMaterialPartFields
          key={`${part.id}-fields`}
          part={part}
          columns={materialColumns([part]).filter(column => column.key !== LOT_FIELD)}
          span={partColumns.length + 4}
          recipe={recipeOf(part)}
          hasConjugateConflict={conflictingIds.has(part.id)}
          editing={editing}
          actions={actions}
          kitActions={kitActions}
        />
      ),
    ]);
    if (removedPart) {
      partRows.splice(Math.min(removedPart.placeIndex, partRows.length), 0, [
        <WorkbenchMaterialUndoRow
          key="undo"
          removed={removedPart}
          span={partColumns.length + 3}
          onUndo={onUndo}
        />,
      ]);
    }
    return (
      <WorkbenchMaterialKitParts
        key={`${kit.id}-parts`}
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

  const rows = items.map((item, index) => [
    rowOf(item, index, items[index - 1], columns, undefined),
    item.donors && (
      <WorkbenchMaterialDonorTable
        key={`${item.id}-sources`}
        item={item}
        donors={item.donors}
        span={columns.length + 4}
        plateNames={plateNames}
        isJustOpened={item.id === openedDonorsId}
        actions={donorActions}
      />
    ),
    kitPartsRow(item),
  ]);
  const removedKitId = removed?.item.kitId;
  const tableRemoved =
    removedKitId && items.some(item => item.id === removedKitId) ? undefined : removed;
  if (tableRemoved) {
    rows.splice(Math.min(tableRemoved.placeIndex, rows.length), 0, [
      <WorkbenchMaterialUndoRow
        key="undo"
        removed={tableRemoved}
        span={columns.length + 3}
        onUndo={onUndo}
      />,
    ]);
  }

  return (
    <>
      {conflicts.map(conflict => (
        <p
          key={`${conflict.panel}|${conflict.color}`}
          className={`mb-2.5 ml-5 text-body-sm ${MATERIAL_WARNING_TEXT}`}
        >
          {conflictNote(conflict)}
        </p>
      ))}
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

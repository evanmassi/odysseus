import { memo, useEffect, useRef } from 'react';

import { Archive, ChevronDown, ChevronRight, ListPlus, PackagePlus } from 'lucide-react';

import { Button, Select, Tooltip, type SelectOption } from '@shared/ui';

import { focusItem } from '../../../../utils/dom/focusItem';
import { flashFresh } from '../../../../utils/dom/freshFlash';
import { canListInstances, instanceListOf } from '../../../../utils/materials/instanceLists';
import { UNSORTED_GROUP, materialFields } from '../../../../utils/materials/materialCatalog';
import { isKit } from '../../../../utils/materials/materialLookup';
import { nameUnderKit } from '../../../../utils/materials/usualKitParts';
import {
  TREE_BRANCH_INDENT,
  WorkbenchTreeRail,
  type TreeRailPlace,
} from '../../board/WorkbenchTreeRail';
import { WorkbenchIndicatorSwatch } from '../plateMap/WorkbenchIndicatorSwatch';

import {
  MATERIAL_PINNED_ACTIONS,
  MATERIAL_PINNED_NAME,
  isZebraRow,
  MATERIAL_CELL,
  MATERIAL_MUTED,
  MATERIAL_NAME,
  MATERIAL_WARNING_TEXT,
  ROW_ACTION,
  ROW_ICON,
  materialRowClass,
} from './materialTableStyles';
import { WorkbenchMaterialEditableCell } from './WorkbenchMaterialEditableCell';
import { WorkbenchMaterialFieldCell } from './WorkbenchMaterialFieldCell';
import { WorkbenchMaterialNameEditor } from './WorkbenchMaterialNameEditor';
import { WorkbenchMaterialRemoveButton } from './WorkbenchMaterialRemoveButton';
import { WorkbenchMaterialTypeSelector } from './WorkbenchMaterialTypeSelector';

import type { MaterialTypeSelection } from './materialSelectOptions';
import type { MaterialCellEditing } from './useMaterialCellEditing';
import type { DiluentUse } from '../../../../utils/dilutions/dilutionDiluents';
import type { MaterialKnowledge } from '../../../../utils/materials/materialGuesser';
import type { RecipeLine } from '../../../../utils/materials/materialRecipe';
import type { PlateSwatch } from '../../../../utils/plateMap/plateSwatches';
import type { FieldDefinition, MaterialItem } from '@odysseus/shared-schemas';

export interface MaterialRowActions {
  makeInstanceOf: (itemId: string, targetId: string) => void;
  moveToKit: (itemId: string, kitId: string) => void;
  startKitParts: (kitId: string) => void;
  togglePartFields: (partId: string) => void;
  rename: (itemId: string, name: string) => void;
  writeField: (itemId: string, definition: FieldDefinition, value: string) => void;
  setUnit: (itemId: string, key: string, unit: string) => void;
  chooseKind: (itemId: string, kind: MaterialTypeSelection) => void;
  requestNewGroup: (itemId: string) => void;
  fillDown: (item: MaterialItem, source: MaterialItem, key: string) => void;
  suggest: (itemId: string, key: string, typed: string) => string[];
  setAside: (item: MaterialItem) => void;
  remove: (item: MaterialItem) => void;
  addRecipeLine: (itemId: string, text: string, known: MaterialKnowledge) => void;
  editRecipeEntry: (
    itemId: string,
    entryId: string,
    change: { amount?: string; unit?: string }
  ) => void;
  removeRecipeEntry: (itemId: string, entryId: string) => void;
  startInstances: (itemId: string) => void;
}

interface WorkbenchMaterialRowProps {
  item: MaterialItem;
  index: number;
  previous: MaterialItem | undefined;
  columns: readonly FieldDefinition[];
  customGroups: readonly string[];
  usage: string;
  recipe: readonly RecipeLine[];
  diluentUse: DiluentUse | undefined;
  hasConjugateConflict: boolean;
  isNameTaken: boolean;
  swatch: PlateSwatch | undefined;
  freshStamp: number | undefined;
  isJustMoved: boolean;
  editing: MaterialCellEditing;
  actions: MaterialRowActions;
  instanceTargets: readonly SelectOption[];
  kitTargets: readonly SelectOption[];
  hasParts: boolean;
  isInUse: boolean;
  partRail: TreeRailPlace | undefined;
  partRailColor: string | undefined;
  kitPrefix: string;
  inheritedLot: string;
  isPartOpen: boolean | undefined;
}

const KIT_MOVE = 'kit:';
const IN_USE_HINT = "In use elsewhere, so it can't go into a list";

const COMPARED_PROPS = new Set<keyof WorkbenchMaterialRowProps>(['columns', 'recipe', 'swatch']);

const isSameList = <Entry,>(
  a: readonly Entry[],
  b: readonly Entry[],
  isSame: (x: Entry, y: Entry) => boolean = (x, y) => x === y
) => a.length === b.length && a.every((entry, index) => isSame(entry, b[index]));

const isSameRecipeLine = (a: RecipeLine, b: RecipeLine) =>
  a.entry === b.entry && a.ingredient === b.ingredient;

const isSameSwatch = (a: PlateSwatch | undefined, b: PlateSwatch | undefined) =>
  a?.color === b?.color && a?.kind === b?.kind;

const isSameRow = (a: WorkbenchMaterialRowProps, b: WorkbenchMaterialRowProps) =>
  isSameList(a.columns, b.columns) &&
  isSameSwatch(a.swatch, b.swatch) &&
  isSameList(a.recipe, b.recipe, isSameRecipeLine) &&
  (Object.keys(a) as Array<keyof WorkbenchMaterialRowProps>).every(
    key => COMPARED_PROPS.has(key) || a[key] === b[key]
  );

export const WorkbenchMaterialRow = memo(function WorkbenchMaterialRow({
  item,
  index,
  previous,
  columns,
  customGroups,
  usage,
  recipe,
  diluentUse,
  hasConjugateConflict,
  isNameTaken,
  swatch,
  freshStamp,
  isJustMoved,
  editing,
  actions,
  instanceTargets,
  kitTargets,
  hasParts,
  isInUse,
  partRail,
  partRailColor,
  kitPrefix,
  inheritedLot,
  isPartOpen,
}: WorkbenchMaterialRowProps) {
  const instanceChoices = instanceTargets
    .filter(target => target.value !== item.id)
    .map(target => (isInUse ? { ...target, disabled: true } : target));
  const kitChoices = hasParts
    ? []
    : kitTargets
        .filter(target => target.value !== item.id)
        .map(target => ({ ...target, value: `${KIT_MOVE}${target.value}` }));
  const moveChoices = item.instances?.rows.length ? [] : [...kitChoices, ...instanceChoices];
  const canGoInList = instanceChoices.length > 0 && !isInUse;
  const moveHint = [
    kitChoices.length ? 'under a kit as one of its parts' : '',
    canGoInList ? 'under a material, into its list' : '',
  ]
    .filter(Boolean)
    .join(', or ');
  const moveTip =
    isInUse && instanceChoices.length
      ? IN_USE_HINT
      : `Move it ${moveHint}${canGoInList ? '; matching fields come along' : ''}`;
  const rowRef = useRef<HTMLTableRowElement>(null);
  const listLabel = instanceListOf(item).label;
  const hasListBelow = !!item.instances?.rows.length || hasParts;
  const hasRail = partRail !== undefined || hasListBelow;
  const fields = materialFields(item);
  const fillDown = (key: string) => () => {
    if (previous && key !== 'name') actions.fillDown(item, previous, key);
  };

  useEffect(() => {
    if (freshStamp) flashFresh(rowRef.current);
  }, [freshStamp]);

  useEffect(() => {
    if (isJustMoved) focusItem(rowRef.current);
  }, [isJustMoved]);

  return (
    <tr
      ref={rowRef}
      data-focus-item
      className={materialRowClass(index)}
      data-zebra={isZebraRow(index) || undefined}
    >
      <WorkbenchMaterialEditableCell
        cell={{ itemId: item.id, key: 'name' }}
        editing={editing}
        className={`${MATERIAL_PINNED_NAME} ${MATERIAL_NAME}`}
        lead={
          hasRail && (
            <>
              {partRail && (
                <WorkbenchTreeRail
                  place={partRail}
                  color={partRailColor}
                  left={-TREE_BRANCH_INDENT}
                />
              )}
              {hasListBelow && <WorkbenchTreeRail place="start" color={swatch?.color} />}
            </>
          )
        }
        display={
          <span className="flex items-center gap-2">
            <WorkbenchIndicatorSwatch swatch={swatch} />
            {nameUnderKit(item.name, kitPrefix) || (
              <span className="font-normal italic text-muted-foreground">Unnamed</span>
            )}
          </span>
        }
        editor={() => (
          <WorkbenchMaterialNameEditor
            itemId={item.id}
            name={item.name}
            kitPrefix={kitPrefix}
            isNameTaken={isNameTaken}
            onRename={name => actions.rename(item.id, name)}
          />
        )}
        onFillDown={fillDown('name')}
      />
      <WorkbenchMaterialEditableCell
        cell={{ itemId: item.id, key: 'type' }}
        editing={editing}
        className={MATERIAL_MUTED}
        display={
          item.group === UNSORTED_GROUP ? (
            <span className="text-label-xs italic text-muted-foreground">choose</span>
          ) : (
            item.type
          )
        }
        editor={() => (
          <WorkbenchMaterialTypeSelector
            kind={item}
            customGroups={customGroups}
            onChoose={kind => actions.chooseKind(item.id, kind)}
            onNewGroup={() => actions.requestNewGroup(item.id)}
          />
        )}
        onFillDown={fillDown('type')}
      />
      {columns.map(column => (
        <WorkbenchMaterialFieldCell
          key={column.key}
          item={item}
          definition={fields.find(own => own.key === column.key) ?? column}
          recipe={recipe}
          hasConjugateConflict={hasConjugateConflict}
          inheritedLot={inheritedLot}
          editing={editing}
          actions={actions}
          onFillDown={fillDown(column.key)}
        />
      ))}
      <td className={`${MATERIAL_CELL} ${MATERIAL_MUTED}`}>
        {diluentUse?.need && (
          <span className="font-semibold text-foreground">
            Need ≈ {diluentUse.need}
            {usage && <span className="font-normal text-muted-foreground"> · </span>}
          </span>
        )}
        {usage || <span className={`italic ${MATERIAL_WARNING_TEXT}`}>Not used</span>}
      </td>
      <td className={`${MATERIAL_PINNED_ACTIONS} ${isPartOpen === undefined ? '' : '!text-left'}`}>
        {isPartOpen !== undefined && (
          <Tooltip content={isPartOpen ? 'Hide fields' : 'Show all fields'}>
            <Button
              variant="ghost"
              size="xs"
              iconOnly
              aria-expanded={isPartOpen}
              aria-label={`${isPartOpen ? 'Hide' : 'Show'} the fields of ${item.name}`}
              onClick={() => actions.togglePartFields(item.id)}
            >
              {isPartOpen ? (
                <ChevronDown className={ROW_ICON} />
              ) : (
                <ChevronRight className={ROW_ICON} />
              )}
            </Button>
          </Tooltip>
        )}
        {canListInstances(item) && !item.instances && (
          <Tooltip content={`Add ${listLabel}`}>
            <Button
              variant="ghost"
              size="xs"
              iconOnly
              className={ROW_ACTION}
              aria-label={`Add ${listLabel} to ${item.name}`}
              onClick={() => actions.startInstances(item.id)}
            >
              <ListPlus className={ROW_ICON} />
            </Button>
          </Tooltip>
        )}
        {isKit(item) && (
          <Tooltip content="Add Part">
            <Button
              variant="ghost"
              size="xs"
              iconOnly
              className={ROW_ACTION}
              aria-label={`Add a part to ${item.name}`}
              onClick={() => actions.startKitParts(item.id)}
            >
              <PackagePlus className={ROW_ICON} />
            </Button>
          </Tooltip>
        )}
        {moveChoices.length > 0 && (
          <Tooltip content={moveTip}>
            <span className={`${ROW_ACTION} inline-flex w-36`}>
              <Select
                size="xs"
                isQuiet
                value=""
                placeholder="Move to…"
                aria-label={`Move ${item.name} to a kit or a material's list`}
                options={moveChoices}
                onChange={choice => {
                  if (!choice) return;
                  const target = String(choice);
                  if (target.startsWith(KIT_MOVE)) {
                    actions.moveToKit(item.id, target.slice(KIT_MOVE.length));
                  } else {
                    actions.makeInstanceOf(item.id, target);
                  }
                }}
              />
            </span>
          </Tooltip>
        )}
        <Tooltip content="Set aside">
          <Button
            variant="ghost"
            size="xs"
            iconOnly
            className={ROW_ACTION}
            aria-label={`Set aside ${item.name}`}
            onClick={() => actions.setAside(item)}
          >
            <Archive className={ROW_ICON} />
          </Button>
        </Tooltip>
        <WorkbenchMaterialRemoveButton name={item.name} onRemove={() => actions.remove(item)} />
      </td>
    </tr>
  );
}, isSameRow);

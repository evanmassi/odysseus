import { useCallback, useEffect, useMemo, useState } from 'react';

import { withGreekLetters } from '@odysseus/shared-schemas';
import { FlaskConical } from 'lucide-react';

import { PanelEmptyState } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useFluorCatalog } from '../../../../hooks/useFluorCatalog';
import { useStableActions } from '../../../../hooks/useStableActions';
import { useUpdateCard } from '../../../../hooks/useUpdateCard';
import { useWorkbenchData } from '../../../../hooks/useWorkbenchSlice';
import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { diluentUses } from '../../../../utils/dilutions/dilutionDiluents';
import { stainingMixLines } from '../../../../utils/flowCytometry/flowCytometryMixSheet';
import { panelDetectorLabels } from '../../../../utils/flowCytometry/flowCytometryPanel';
import { keepFluorInFile } from '../../../../utils/fluors/fileFluors';
import { resolveFluor } from '../../../../utils/fluors/fluorPicks';
import { nameUsage } from '../../../../utils/formulas/nameUsage';
import {
  CONJUGATE_FIELD,
  conjugateConflicts,
} from '../../../../utils/materials/conjugateConflicts';
import { instanceListOf } from '../../../../utils/materials/instanceLists';
import {
  ANTIBODY_GROUP,
  KITS_GROUP,
  materialFields,
  materialGroupsOf,
  LOT_FIELD,
} from '../../../../utils/materials/materialCatalog';
import { guessMaterial } from '../../../../utils/materials/materialGuesser';
import {
  INSTANCE_KEYS,
  addCustomInstanceField,
  addInstancesNamed,
  hasInstances,
  instanceTargetsOf,
  moveIntoInstances,
  instanceFieldChoices,
  recallInstance,
  startInstances,
  toggleInstanceField,
  writeInstanceField,
} from '../../../../utils/materials/materialInstances';
import {
  groupStartingFields,
  OTHER_TYPE,
  UNSORTED_GROUP,
  applyMaterialType,
  copyMaterialField,
  materialColumns,
  materialFromGuess,
  switchLot,
  writeMaterialField,
} from '../../../../utils/materials/materialItems';
import {
  addKitPart,
  addUsualParts,
  isKitPart,
  kitIdsOf,
  kitTargetsOf,
  moveIntoKit,
} from '../../../../utils/materials/materialKits';
import { listedMaterials } from '../../../../utils/materials/materialLookup';
import {
  knownInstances,
  learnedInstanceFields,
  materialKindKey,
  materialKnowledge,
  startingInstanceFieldsOf,
} from '../../../../utils/materials/materialMemory';
import {
  addRecipeLine,
  editRecipeEntry,
  recipeLines,
  recipesUsing,
  removeRecipeEntry,
} from '../../../../utils/materials/materialRecipe';
import {
  addCustomSectionField,
  fieldChoices,
  hideSectionField,
  toggleSectionField,
} from '../../../../utils/materials/materialSectionFields';
import { fieldSuggestions } from '../../../../utils/materials/materialSuggestions';
import { plateNameOffers } from '../../../../utils/materials/plateNameOffers';
import { defaultPartsOf, kitPartLabel } from '../../../../utils/materials/usualKitParts';
import { materialWellCounts } from '../../../../utils/plateMap/plateMapNames';
import {
  acceptStepReadings,
  readStepReadings,
  type MaterialReading,
} from '../../../../utils/steps/stepReadings';
import { materialsById } from '../../../../utils/values/valueEdits';

import { useMaterialAdding } from './useMaterialAdding';
import { useMaterialCellEditing, type MaterialCell } from './useMaterialCellEditing';
import { useMaterialRemoval } from './useMaterialRemoval';
import { WorkbenchMaterialAddBar, type NewGroupTarget } from './WorkbenchMaterialAddBar';
import { WorkbenchMaterialGroupDialog } from './WorkbenchMaterialGroupDialog';
import { type MaterialSectionActions } from './WorkbenchMaterialHeaderRow';
import { type InstanceTableActions } from './WorkbenchMaterialInstanceTable';
import { type KitPartsActions } from './WorkbenchMaterialKitParts';
import { WorkbenchMaterialPlateNamesSection } from './WorkbenchMaterialPlateNamesSection';
import { WorkbenchMaterialReadingsSection } from './WorkbenchMaterialReadingsSection';
import { WorkbenchMaterialSection } from './WorkbenchMaterialSection';
import { WorkbenchMaterialSetAsideSection } from './WorkbenchMaterialSetAsideSection';
import { WorkbenchMaterialStainingMixesSection } from './WorkbenchMaterialStainingMixesSection';
import { WorkbenchMaterialTable, type KitView } from './WorkbenchMaterialTable';

import type { MaterialTypeSelection } from './materialSelectOptions';
import type { MaterialRowActions } from './WorkbenchMaterialRow';
import type {
  MaterialItem,
  MaterialInstance,
  MaterialsCard,
  Protocol,
} from '@odysseus/shared-schemas';

interface WorkbenchMaterialsPanelProps {
  card: MaterialsCard;
}

type GroupDialogTarget = NewGroupTarget | { place: 'item'; itemId: string };

interface FieldMenuState {
  group: string;
  query: string;
}

const LEARN_DELAY_MS = 250;
const FIXED_CELLS = ['name', 'type'];
const PART_CELLS = [...FIXED_CELLS, LOT_FIELD];

const toggled = (ids: ReadonlySet<string>, id: string): ReadonlySet<string> =>
  ids.has(id) ? new Set([...ids].filter(other => other !== id)) : new Set([...ids, id]);

const NAME_CELL = 'name';

const cellValue = ({ itemId, key }: MaterialCell): string =>
  useWorkbenchStore.getState().protocol.materials.items.find(item => item.id === itemId)?.values[
    key
  ] ?? '';

export function WorkbenchMaterialsPanel({ card }: WorkbenchMaterialsPanelProps) {
  const materials = useWorkbenchStore(state => state.protocol.materials);
  const plateMaps = useWorkbenchStore(state => state.protocol.plateMaps);
  const flowCytometryPanels = useWorkbenchStore(state => state.protocol.flowCytometryPanels);
  const materialsOnly = useMemo(() => ({ materials }), [materials]);
  const takenNameIdList = useWorkbenchData(state => [...state.board.takenNameIds]);
  const takenNameIds = useMemo(() => new Set(takenNameIdList), [takenNameIdList]);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const updateCard = useUpdateCard(card);
  const memory = useMaterialMemoryStore(state => state.memory);
  const catalog = useFluorCatalog();
  const rememberKind = useMaterialMemoryStore(state => state.rememberKind);
  const learnFromMaterials = useMaterialMemoryStore(state => state.learnFromMaterials);
  const toggleStartingField = useMaterialMemoryStore(state => state.toggleStartingField);
  const [fresh, setFresh] = useState({ ids: new Set<string>(), stamp: 0 });
  const [fieldMenu, setFieldMenu] = useState<FieldMenuState>();
  const [groupDialogTarget, setGroupDialogTarget] = useState<GroupDialogTarget>();
  const [openedInstancesId, setOpenedInstancesId] = useState<string>();
  const [foldedKitIds, setFoldedKitIds] = useState<ReadonlySet<string>>(new Set());
  const [openKitIds, setOpenKitIds] = useState<ReadonlySet<string>>(new Set());
  const [justOpenedKitId, setJustOpenedKitId] = useState<string>();
  const [openPartIds, setOpenPartIds] = useState<ReadonlySet<string>>(new Set());
  const [removingKit, setRemovingKit] = useState<MaterialItem>();

  const markFresh = useCallback(
    (ids: readonly string[]) =>
      setFresh(current => ({ ids: new Set(ids), stamp: current.stamp + 1 })),
    []
  );
  const fileFluors = useWorkbenchStore(state => state.protocol.fluors);
  const known = useMemo(
    () => materialKnowledge(memory, { materials, fluors: fileFluors }),
    [memory, materials, fileFluors]
  );
  const adding = useMaterialAdding(known, markFresh);
  const removal = useMaterialRemoval(id => markFresh([id]));
  const { removed } = removal;

  const kitIds = useMemo(() => kitIdsOf(materials.items), [materials.items]);
  const kitParts = useMemo(() => {
    const parts = new Map<string, MaterialItem[]>();
    for (const item of materials.items) {
      if (item.isSetAside || !isKitPart(item, kitIds) || !item.kitId) continue;
      parts.set(item.kitId, [...(parts.get(item.kitId) ?? []), item]);
    }
    return parts;
  }, [materials.items, kitIds]);
  const removedGroup =
    removed && (isKitPart(removed.item, kitIds) ? KITS_GROUP : removed.item.group);
  const sections = useMemo(
    () =>
      materialGroupsOf(materials.customGroups)
        .map(group => {
          const items = materials.items.filter(
            item => item.group === group.key && !item.isSetAside && !isKitPart(item, kitIds)
          );
          return {
            group,
            items,
            columns: materialColumns(items),
            conflicts: group.key === ANTIBODY_GROUP ? conjugateConflicts(items) : [],
            isFolded: card.foldedGroups.includes(group.key),
            removed:
              removed && !removed.isFromSetAside && removedGroup === group.key
                ? removed
                : undefined,
          };
        })
        .filter(section => section.items.length || section.removed)
        .sort(
          (x, y) => Number(y.group.key === UNSORTED_GROUP) - Number(x.group.key === UNSORTED_GROUP)
        ),
    [materials, card.foldedGroups, removed, removedGroup, kitIds]
  );
  const setAsideIds = new Set(materials.items.filter(item => item.isSetAside).map(item => item.id));
  const setAsideItems = materials.items.filter(
    item =>
      item.isSetAside && !(item.kitId && kitIds.has(item.kitId) && setAsideIds.has(item.kitId))
  );
  const itemIds = useMemo(() => materials.items.map(item => item.id), [materials.items]);
  const usageEntries = useWorkbenchData(state => [
    ...nameUsage(state.protocol, state.board, itemIds),
  ]);
  const usage = useMemo(() => new Map(usageEntries), [usageEntries]);
  const diluentUseList = useWorkbenchData(state => diluentUses(state.protocol, state.board));
  const diluentUseById = useMemo(
    () => new Map(diluentUseList.map(use => [use.materialId, use])),
    [diluentUseList]
  );
  const readings = useWorkbenchData(
    state => readStepReadings(state.protocol, state.board).materials
  );
  const allMaterials = useMemo(() => materialsById(materialsOnly), [materialsOnly]);
  const recipeUsers = useMemo(() => recipesUsing([...allMaterials.values()]), [allMaterials]);
  const plateWells = useMemo(() => {
    const counts = materialWellCounts(plateMaps, [...allMaterials.values()]);
    return new Map([...counts].map(([material, count]) => [material.id, count]));
  }, [plateMaps, allMaterials]);
  const panelDetectors = useMemo(
    () => panelDetectorLabels({ flowCytometryPanels }),
    [flowCytometryPanels]
  );
  const plateOffers = useWorkbenchData(state => plateNameOffers(state.protocol));
  const board = useWorkbenchStore(state => state.board);
  const stainingMixes = useMemo(
    () => stainingMixLines({ materials, plateMaps, flowCytometryPanels }, board),
    [materials, plateMaps, flowCytometryPanels, board]
  );
  const instanceTargets = useMemo(() => instanceTargetsOf(materialsOnly), [materialsOnly]);
  const kitTargets = useMemo(() => kitTargetsOf(materialsOnly), [materialsOnly]);
  const kitView = useMemo<KitView>(
    () => ({
      foldedIds: foldedKitIds,
      openIds: openKitIds,
      openPartIds,
      justOpenedId: justOpenedKitId,
    }),
    [foldedKitIds, openKitIds, openPartIds, justOpenedKitId]
  );
  const cellOrder = useMemo(
    () =>
      sections
        .filter(section => !section.isFolded)
        .flatMap(section =>
          section.items.flatMap(item => [
            ...[...FIXED_CELLS, ...section.columns.map(column => column.key)].map(key => ({
              itemId: item.id,
              key,
            })),
            ...(foldedKitIds.has(item.id) ? [] : (kitParts.get(item.id) ?? [])).flatMap(part =>
              [
                ...PART_CELLS,
                ...(openPartIds.has(part.id)
                  ? materialColumns([part])
                      .map(column => column.key)
                      .filter(key => key !== LOT_FIELD)
                  : []),
              ].map(key => ({ itemId: part.id, key }))
            ),
          ])
        ),
    [sections, kitParts, foldedKitIds, openPartIds]
  );

  const updateItem = useCallback(
    (itemId: string, recipe: (item: MaterialItem, draft: Protocol) => void) =>
      updateProtocol(draft => {
        const item = draft.materials.items.find(candidate => candidate.id === itemId);
        if (item) recipe(item, draft);
      }),
    [updateProtocol]
  );

  const finishCell = useCallback(
    (cell: MaterialCell, enteredWith: string) => {
      if (INSTANCE_KEYS.includes(cell.key)) {
        updateItem(cell.itemId, item => switchLot(item, memory, cell.key, enteredWith));
      } else if (cell.key === CONJUGATE_FIELD) {
        updateItem(cell.itemId, (item, draft) => {
          const typed = item.values[cell.key] ?? '';
          const { name, toKeep } = resolveFluor(catalog, Object.values(memory.fluors), typed);
          if (toKeep) keepFluorInFile(draft, toKeep);
          if (name !== typed) item.values[cell.key] = name;
        });
      } else if (cell.key === NAME_CELL) {
        updateItem(cell.itemId, item => {
          item.name = withGreekLetters(item.name);
        });
      } else {
        updateItem(cell.itemId, item => {
          const definition = materialFields(item).find(field => field.key === cell.key);
          const text = item.values[cell.key];
          if (definition?.kind === 'text' && text) item.values[cell.key] = withGreekLetters(text);
        });
      }
    },
    [updateItem, catalog, memory]
  );
  const editing = useMaterialCellEditing(cellOrder, finishCell, cellValue);
  const isEditingCell = editing.cell !== undefined;

  useEffect(() => {
    if (isEditingCell) return;
    const timer = setTimeout(() => learnFromMaterials(materials.items), LEARN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [materials.items, isEditingCell, learnFromMaterials]);

  const setItemKind = (itemId: string, { group, type }: MaterialTypeSelection) => {
    const name = materials.items.find(item => item.id === itemId)?.name ?? '';
    updateItem(itemId, item => applyMaterialType(item, group, type, memory));
    rememberKind(name, group, type);
    editing.stop();
  };

  const rowActions = useStableActions<MaterialRowActions>({
    rename: (itemId, name) =>
      updateItem(itemId, item => {
        item.name = name;
      }),
    writeField: (itemId, definition, value) =>
      updateItem(itemId, item => writeMaterialField(item, definition, value)),
    setUnit: (itemId, key, unit) =>
      updateItem(itemId, item => {
        item.units[key] = unit;
      }),
    chooseKind: setItemKind,
    requestNewGroup: itemId => setGroupDialogTarget({ place: 'item', itemId }),
    fillDown: (item, source, key) => {
      if (key === 'type') {
        updateItem(item.id, draft => applyMaterialType(draft, source.group, source.type, memory));
        rememberKind(item.name, source.group, source.type);
      } else {
        updateItem(item.id, draft => copyMaterialField(draft, source, key));
      }
    },
    suggest: (itemId, key, typed) =>
      fieldSuggestions(useWorkbenchStore.getState().protocol, key, typed, itemId),
    setAside: item => {
      editing.stop();
      removal.setAside(item);
    },
    remove: item => {
      editing.stop();
      if (materials.items.some(other => other.kitId === item.id)) setRemovingKit(item);
      else removal.remove(item);
    },
    addRecipeLine: (itemId, text) =>
      updateProtocol(draft =>
        addRecipeLine(draft, itemId, text, name =>
          materialFromGuess(guessMaterial(name, known), memory)
        )
      ),
    editRecipeEntry: (itemId, entryId, change) =>
      updateProtocol(draft => editRecipeEntry(draft, itemId, entryId, change)),
    removeRecipeEntry: (itemId, entryId) =>
      updateProtocol(draft => removeRecipeEntry(draft, itemId, entryId)),
    makeInstanceOf: (itemId, targetId) =>
      updateProtocol(draft => {
        const target = listedMaterials(draft).find(candidate => candidate.id === targetId);
        if (!target) return;
        startInstances(
          target,
          startingInstanceFieldsOf(memory, target),
          learnedInstanceFields(memory, target)
        );
        moveIntoInstances(draft, itemId, targetId);
      }),
    moveToKit: (itemId, kitId) => updateProtocol(draft => moveIntoKit(draft, itemId, kitId)),
    startKitParts: kitId => {
      setOpenKitIds(current => new Set([...current, kitId]));
      setFoldedKitIds(current => new Set([...current].filter(id => id !== kitId)));
      setJustOpenedKitId(kitId);
    },
    togglePartFields: partId => setOpenPartIds(current => toggled(current, partId)),
    startInstances: itemId => {
      updateItem(itemId, item =>
        startInstances(
          item,
          startingInstanceFieldsOf(memory, item),
          learnedInstanceFields(memory, item)
        )
      );
      setOpenedInstancesId(itemId);
    },
  });

  useEffect(() => {
    if (openedInstancesId) setOpenedInstancesId(undefined);
  }, [openedInstancesId]);

  useEffect(() => {
    if (justOpenedKitId) setJustOpenedKitId(undefined);
  }, [justOpenedKitId]);

  const kitActions = useStableActions<KitPartsActions>({
    addPart: (kitId, name) => {
      let partId = '';
      updateProtocol(draft => {
        partId = addKitPart(draft, kitId, name, typed =>
          materialFromGuess(guessMaterial(typed, known), memory)
        );
      });
      if (partId) markFresh([partId]);
    },
    addDefaults: (kitId, names) => {
      let partIds: string[] = [];
      updateProtocol(draft => {
        const kit = draft.materials.items.find(item => item.id === kitId);
        if (!kit) return;
        const chosen = defaultPartsOf(kit, memory).filter(part => names.includes(part.name));
        partIds = addUsualParts(draft, kitId, kitPartLabel(kit), chosen);
      });
      markFresh(partIds);
    },
    toggleFold: kitId => setFoldedKitIds(current => toggled(current, kitId)),
    close: kitId => setOpenKitIds(current => new Set([...current].filter(id => id !== kitId))),
    fieldChoices: part =>
      fieldChoices([part], new Set(materialColumns([part]).map(column => column.key)), memory),
    toggleField: (partId, key) =>
      updateItem(partId, item => toggleSectionField([item], key, memory)),
    addCustomField: (partId, label) =>
      updateItem(partId, item => addCustomSectionField([item], label)),
    togglePin: (group, key) =>
      toggleStartingField('startingFields', group, key, groupStartingFields(memory, group)),
    pinnedKeys: group => new Set(groupStartingFields(memory, group)),
  });

  const updateInstance = (
    itemId: string,
    instanceId: string,
    change: (instance: MaterialInstance, draft: Protocol) => void
  ) =>
    updateItem(itemId, (item, draft) => {
      const instance = item.instances?.rows.find(row => row.id === instanceId);
      if (instance) change(instance, draft);
    });

  const instanceActions = useStableActions<InstanceTableActions>({
    renameList: (itemId, label) =>
      updateItem(itemId, item => {
        if (item.instances) item.instances.label = label || instanceListOf(item).label;
      }),
    removeList: itemId =>
      updateItem(itemId, item => {
        delete item.instances;
      }),
    add: (itemId, names) =>
      updateItem(itemId, item =>
        addInstancesNamed(
          item,
          names,
          startingInstanceFieldsOf(memory, item),
          learnedInstanceFields(memory, item)
        )
      ),
    recall: (itemId, remembered) =>
      updateItem(itemId, item => {
        if (hasInstances(item)) recallInstance(item, remembered);
      }),
    rename: (itemId, instanceId, name) =>
      updateInstance(itemId, instanceId, instance => {
        instance.name = name;
      }),
    finishRename: (itemId, instanceId) =>
      updateInstance(itemId, instanceId, instance => {
        instance.name = withGreekLetters(instance.name.trim());
      }),
    write: (itemId, instanceId, key, value) =>
      updateItem(itemId, item => {
        const instance = item.instances?.rows.find(row => row.id === instanceId);
        if (item.instances && instance) writeInstanceField(item.instances, instance, key, value);
      }),
    writeUnit: (itemId, instanceId, key, unit) =>
      updateInstance(itemId, instanceId, instance => {
        instance.units[key] = unit;
      }),
    remove: (itemId, instanceId) =>
      updateItem(itemId, item => {
        if (item.instances)
          item.instances.rows = item.instances.rows.filter(row => row.id !== instanceId);
      }),
    toggleField: (itemId, key) =>
      updateItem(itemId, item => {
        if (hasInstances(item)) toggleInstanceField(item, key, learnedInstanceFields(memory, item));
      }),
    addCustomField: (itemId, label) =>
      updateItem(itemId, item => {
        if (item.instances) addCustomInstanceField(item.instances, label);
      }),
    togglePin: (item, key) =>
      toggleStartingField(
        'startingInstanceFields',
        materialKindKey(item),
        key,
        startingInstanceFieldsOf(memory, item)
      ),
    known: (item, typed) => knownInstances(memory, item, typed, item.instances.rows),
    fieldChoices: item => instanceFieldChoices(item, learnedInstanceFields(memory, item)),
    pinnedKeys: item => new Set(startingInstanceFieldsOf(memory, item)),
  });
  const plateNames = useMemo(() => plateOffers.map(offer => offer.name), [plateOffers]);
  const removingKitName = removingKit?.name.trim() ? removingKit.name.trim() : 'This kit';

  const updateGroupItems = (group: string, recipe: (items: MaterialItem[]) => void) =>
    updateProtocol(draft => recipe(draft.materials.items.filter(item => item.group === group)));

  const sectionActions = useStableActions<MaterialSectionActions>({
    hideColumn: (group, fieldKey) =>
      updateGroupItems(group, items => hideSectionField(items, fieldKey)),
    toggleFieldMenu: group =>
      setFieldMenu(current => (current?.group === group ? undefined : { group, query: '' })),
  });

  const toggleFold = (group: string) =>
    updateCard(draft => {
      draft.foldedGroups = draft.foldedGroups.includes(group)
        ? draft.foldedGroups.filter(folded => folded !== group)
        : [...draft.foldedGroups, group];
    });

  const acceptReadings = (accepted: readonly MaterialReading[]) =>
    updateProtocol(draft =>
      acceptStepReadings(draft, { materials: accepted }, name =>
        materialFromGuess(guessMaterial(name, known), memory)
      )
    );

  const createGroup = (label: string) => {
    const target = groupDialogTarget;
    setGroupDialogTarget(undefined);
    const trimmed = withGreekLetters(label.trim());
    if (!target || !trimmed) return;
    const sameLabel = (candidate: { label: string }) =>
      candidate.label.toLowerCase() === trimmed.toLowerCase();
    if (!materialGroupsOf(materials.customGroups).some(sameLabel)) {
      updateProtocol(draft => {
        draft.materials.customGroups.push(trimmed);
      });
    }
    const group = materialGroupsOf([...materials.customGroups, trimmed]).find(sameLabel);
    if (!group) return;
    const kind = { group: group.key, type: OTHER_TYPE };
    if (target.place === 'guess') adding.chooseKind(kind);
    else if (target.place === 'paste') adding.setPasteRowKind(target.index, kind);
    else setItemKind(target.itemId, kind);
  };

  return (
    <div className="px-4 py-3">
      <WorkbenchMaterialAddBar
        adding={adding}
        items={materials.items}
        customGroups={materials.customGroups}
        onNewGroup={setGroupDialogTarget}
      />
      <div className="space-y-7">
        {sections.length ? (
          sections.map(section => {
            const { key } = section.group;
            const isFieldMenuOpen = fieldMenu?.group === key;
            const query = isFieldMenuOpen ? fieldMenu.query : '';
            return (
              <WorkbenchMaterialSection
                key={key}
                title={section.group.label}
                count={section.items.length}
                isFolded={section.isFolded}
                onToggleFold={() => toggleFold(key)}
              >
                <WorkbenchMaterialTable
                  group={key}
                  items={section.items}
                  columns={section.columns}
                  conflicts={section.conflicts}
                  customGroups={materials.customGroups}
                  usage={usage}
                  recipeOf={item => recipeLines(item, allMaterials)}
                  recipeUsers={recipeUsers}
                  plateWells={plateWells}
                  diluentUses={diluentUseById}
                  panelDetectors={panelDetectors}
                  takenNameIds={takenNameIds}
                  fresh={fresh}
                  removed={section.removed}
                  editing={editing}
                  actions={rowActions}
                  instanceTargets={instanceTargets}
                  kitTargets={kitTargets}
                  kitParts={kitParts}
                  kitView={kitView}
                  kitActions={kitActions}
                  instanceActions={instanceActions}
                  plateNames={plateNames}
                  openedInstancesId={openedInstancesId}
                  fieldMenu={{
                    isOpen: isFieldMenuOpen,
                    choices: isFieldMenuOpen
                      ? fieldChoices(
                          section.items,
                          new Set(section.columns.map(column => column.key)),
                          memory
                        )
                      : [],
                    pinnedKeys: new Set(groupStartingFields(memory, key)),
                    query,
                    onQueryChange: next => setFieldMenu({ group: key, query: next }),
                    onToggle: fieldKey =>
                      updateGroupItems(key, items => toggleSectionField(items, fieldKey, memory)),
                    onTogglePin: fieldKey =>
                      toggleStartingField(
                        'startingFields',
                        key,
                        fieldKey,
                        groupStartingFields(memory, key)
                      ),
                    onAddCustom: () => {
                      const label = withGreekLetters(query.trim());
                      if (!label) return;
                      updateGroupItems(key, items => addCustomSectionField(items, label));
                      setFieldMenu({ group: key, query: '' });
                    },
                    onClose: () => setFieldMenu(undefined),
                  }}
                  sectionActions={sectionActions}
                  onUndo={removal.undo}
                />
              </WorkbenchMaterialSection>
            );
          })
        ) : (
          <PanelEmptyState
            icon={FlaskConical}
            message="Add materials above"
            description="Type a name, or paste a list"
          />
        )}
        {stainingMixes.length > 0 && (
          <WorkbenchMaterialStainingMixesSection lines={stainingMixes} />
        )}
        {readings.length > 0 && (
          <WorkbenchMaterialReadingsSection
            readings={readings}
            guessType={name => guessMaterial(name, known).type}
            onAccept={acceptReadings}
            onIgnore={reading =>
              updateProtocol(draft => {
                draft.ignoredSuggestions.push(reading.key);
              })
            }
          />
        )}
        {plateOffers.length > 0 && <WorkbenchMaterialPlateNamesSection offers={plateOffers} />}
        {(setAsideItems.length > 0 || removed?.isFromSetAside) && (
          <WorkbenchMaterialSetAsideSection
            items={setAsideItems}
            usage={usage}
            isOpen={card.isSetAsideOpen}
            removed={removed?.isFromSetAside ? removed : undefined}
            onToggleOpen={() =>
              updateCard(draft => {
                draft.isSetAsideOpen = !draft.isSetAsideOpen;
              })
            }
            onRestore={removal.restoreSetAside}
            onRemove={rowActions.remove}
            onUndo={removal.undo}
          />
        )}
      </div>
      <ConfirmDialog
        isOpen={!!removingKit}
        variant="danger"
        title="Remove kit"
        message={`${removingKitName} is removed along with its ${
          materials.items.filter(item => item.kitId === removingKit?.id).length
        } parts.`}
        confirmText="Remove"
        onConfirm={() => {
          if (removingKit) removal.remove(removingKit);
          setRemovingKit(undefined);
        }}
        onCancel={() => setRemovingKit(undefined)}
      />
      <WorkbenchMaterialGroupDialog
        isOpen={!!groupDialogTarget}
        onCreate={createGroup}
        onCancel={() => setGroupDialogTarget(undefined)}
      />
    </div>
  );
}

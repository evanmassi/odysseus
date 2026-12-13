import { useMemo } from 'react';

import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { BUILT_IN_CYTOMETERS } from '../../../../utils/flowCytometry/cytometerCatalog';
import {
  newMarkerMaterial,
  newSecondaryMaterial,
  reagentStaining,
  SECONDARY_STAINING,
} from '../../../../utils/flowCytometry/flowCytometryPanel';
import { keepFluorsUsedBy } from '../../../../utils/fluors/fileFluors';
import { createId } from '../../../../utils/ids/createId';
import { materialFields } from '../../../../utils/materials/materialCatalog';
import {
  ensureMaterial,
  materialCreator,
  writeMaterialField,
} from '../../../../utils/materials/materialItems';
import { displayNameOf, materialNamed } from '../../../../utils/materials/materialLookup';
import { materialKnowledge } from '../../../../utils/materials/materialMemory';
import { unpaintStains } from '../../../../utils/plateMap/stainSide';

import type { MaterialKnowledge } from '../../../../utils/materials/materialGuesser';
import type {
  FlowCytometryPanel,
  Protocol,
  Stain,
  FieldDefinition,
  MaterialItem,
} from '@odysseus/shared-schemas';

type PanelRow = FlowCytometryPanel['markers'][number];

export interface FlowCytometryActions {
  pickCytometer: (name: string) => void;
  addMarker: (materialId: string, detectorId: string) => void;
  createMarker: (text: string, detectorId: string, known: MaterialKnowledge) => void;
  markerOnPanel: (text: string) => string | undefined;
  changeRow: (rowId: string, change: Partial<Omit<PanelRow, 'id' | 'materialId'>>) => void;
  removeMarker: (rowId: string) => void;
  setSecondary: (
    rowId: string,
    materialId: string | undefined,
    detectorFor: (material: MaterialItem) => string | undefined
  ) => void;
  createSecondary: (
    rowId: string,
    text: string,
    detectorFor: (material: MaterialItem) => string | undefined,
    known: MaterialKnowledge
  ) => void;
  setSecondaryStaining: (rowId: string, staining: string) => void;
  writeMaterial: (materialId: string, key: string, value: string) => void;
  addStains: (stains: Stain[]) => void;
  renameStain: (stainId: string, name: string) => void;
  toggleStainMarker: (stainId: string, rowId: string) => void;
  removeStain: (stainId: string) => void;
  addPlus: (stainId: string, materialId: string, ownStaining: string | undefined) => void;
  createPlus: (
    stainId: string,
    text: string,
    ownStaining: string | undefined,
    known: MaterialKnowledge
  ) => void;
  setPlusStaining: (stainId: string, plusId: string, staining: string) => void;
  setPlusAmount: (stainId: string, plusId: string, amount: string) => void;
  setPlusUnit: (stainId: string, plusId: string, unit: string) => void;
  removePlus: (stainId: string, plusId: string) => void;
  setPanelBuffer: (materialId: string | undefined) => void;
  createPanelBuffer: (text: string, known: MaterialKnowledge) => void;
  setMixBuffer: (stainIds: readonly string[], staining: string, materialId: string) => void;
  createMixBuffer: (
    stainIds: readonly string[],
    staining: string,
    text: string,
    known: MaterialKnowledge
  ) => void;
}

const fieldFor = (item: MaterialItem, key: string): FieldDefinition =>
  materialFields(item).find(definition => definition.key === key) ?? {
    key,
    label: key.charAt(0).toUpperCase() + key.slice(1),
    kind: 'text',
    scope: 'material',
    unit: '',
    options: [],
  };

function setStainBuffers(
  panel: FlowCytometryPanel,
  stainIds: readonly string[],
  staining: string,
  materialId: string
): void {
  const key = normalizeMaterialKey(staining);
  for (const stain of panel.stains.filter(candidate => stainIds.includes(candidate.id))) {
    const buffers = { ...stain.buffers };
    if (materialId === panel.buffer) delete buffers[key];
    else buffers[key] = materialId;
    if (Object.keys(buffers).length) stain.buffers = buffers;
    else delete stain.buffers;
  }
}

function addReagent(
  draft: Protocol,
  panelId: string,
  stainId: string,
  material: MaterialItem,
  ownStaining: string | undefined
): void {
  const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
  const stain = panel?.stains.find(candidate => candidate.id === stainId);
  if (!panel || !stain) return;
  const staining = reagentStaining(panel, stain.plus, material, ownStaining);
  const isInStep = stain.plus.some(
    entry => entry.materialId === material.id && entry.staining === staining
  );
  if (!isInStep) stain.plus.push({ id: createId(), materialId: material.id, staining });
}

export function useFlowCytometryActions(panelId: string, pageId: string): FlowCytometryActions {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const memory = useMaterialMemoryStore(state => state.memory);

  return useMemo(() => {
    const ensureGuessed = (draft: Protocol, text: string, known: MaterialKnowledge) =>
      ensureMaterial(draft, text, materialCreator(draft, known, memory), pageId);
    const updatePanel = (recipe: (panel: FlowCytometryPanel) => void) =>
      updateProtocol(draft => {
        const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
        if (panel) recipe(panel);
      });
    const updateRow = (rowId: string, recipe: (row: PanelRow) => void) =>
      updatePanel(draft => {
        const row = draft.markers.find(candidate => candidate.id === rowId);
        if (row) recipe(row);
      });
    const updateStain = (stainId: string, recipe: (stain: Stain) => void) =>
      updatePanel(draft => {
        const stain = draft.stains.find(candidate => candidate.id === stainId);
        if (stain) recipe(stain);
      });
    return {
      pickCytometer: name =>
        updatePanel(draft => {
          const picked = BUILT_IN_CYTOMETERS.find(cytometer => cytometer.name === name);
          if (picked) draft.cytometer = structuredClone(picked);
        }),
      addMarker: (materialId, detectorId) =>
        updatePanel(draft => {
          draft.markers.push({
            id: createId(),
            materialId,
            detectorId,
            staining: '',
          });
        }),
      markerOnPanel: text => {
        const { protocol } = useWorkbenchStore.getState();
        const { name } = newMarkerMaterial(text, materialKnowledge(memory, protocol), memory);
        const listed = materialNamed(protocol, name);
        const panel = protocol.flowCytometryPanels.find(candidate => candidate.id === panelId);
        const isOnPanel = panel?.markers.some(row => row.materialId === listed?.id);
        return listed && isOnPanel ? displayNameOf(listed) : undefined;
      },
      createMarker: (text, detectorId, known) =>
        updateProtocol(draft => {
          const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
          if (!panel) return;
          const created = newMarkerMaterial(text, known, memory);
          const material = ensureMaterial(draft, created.name, () => created, pageId);
          keepFluorsUsedBy(draft, [material], known.fluors);
          if (panel.markers.some(row => row.materialId === material.id)) return;
          panel.markers.push({
            id: createId(),
            materialId: material.id,
            detectorId,
            staining: '',
          });
        }),
      changeRow: (rowId, change) => updateRow(rowId, row => Object.assign(row, change)),
      setSecondary: (rowId, materialId, detectorFor) =>
        updateProtocol(draft => {
          const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
          const row = panel?.markers.find(candidate => candidate.id === rowId);
          if (!row) return;
          const material = draft.materials.items.find(item => item.id === materialId);
          if (!material) {
            delete row.secondary;
            return;
          }
          row.secondary = {
            materialId: material.id,
            staining: row.secondary?.staining ?? SECONDARY_STAINING,
          };
          row.detectorId = detectorFor(material) ?? row.detectorId;
        }),
      createSecondary: (rowId, text, detectorFor, known) =>
        updateProtocol(draft => {
          const created = newSecondaryMaterial(text, known, memory);
          const material = ensureMaterial(draft, created.name, () => created, pageId);
          keepFluorsUsedBy(draft, [material], known.fluors);
          const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
          const row = panel?.markers.find(candidate => candidate.id === rowId);
          if (!row) return;
          row.secondary = {
            materialId: material.id,
            staining: row.secondary?.staining ?? SECONDARY_STAINING,
          };
          row.detectorId = detectorFor(material) ?? row.detectorId;
        }),
      setSecondaryStaining: (rowId, staining) =>
        updateRow(rowId, row => {
          if (row.secondary) row.secondary.staining = staining;
        }),
      removeMarker: rowId =>
        updatePanel(draft => {
          draft.markers = draft.markers.filter(row => row.id !== rowId);
          draft.stains.forEach(stain => {
            stain.markerIds = stain.markerIds.filter(id => id !== rowId);
          });
        }),
      writeMaterial: (materialId, key, value) =>
        updateProtocol(draft => {
          const item = draft.materials.items.find(candidate => candidate.id === materialId);
          if (item) writeMaterialField(item, fieldFor(item, key), value);
        }),
      addStains: stains =>
        updatePanel(draft => {
          draft.stains.push(...stains);
        }),
      renameStain: (stainId, name) =>
        updateStain(stainId, stain => {
          stain.name = name;
        }),
      toggleStainMarker: (stainId, rowId) =>
        updateStain(stainId, stain => {
          stain.markerIds = stain.markerIds.includes(rowId)
            ? stain.markerIds.filter(id => id !== rowId)
            : [...stain.markerIds, rowId];
        }),
      removeStain: stainId =>
        updateProtocol(draft => {
          const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
          if (panel) panel.stains = panel.stains.filter(stain => stain.id !== stainId);
          unpaintStains(draft.plateMaps, new Set([stainId]));
        }),
      addPlus: (stainId, materialId, ownStaining) =>
        updateProtocol(draft => {
          const material = draft.materials.items.find(item => item.id === materialId);
          if (material) addReagent(draft, panelId, stainId, material, ownStaining);
        }),
      createPlus: (stainId, text, ownStaining, known) =>
        updateProtocol(draft => {
          const material = ensureGuessed(draft, text, known);
          addReagent(draft, panelId, stainId, material, ownStaining);
        }),
      setPlusStaining: (stainId, plusId, staining) =>
        updateStain(stainId, stain => {
          const plus = stain.plus.find(candidate => candidate.id === plusId);
          if (plus) plus.staining = staining;
        }),
      setPlusAmount: (stainId, plusId, amount) =>
        updateStain(stainId, stain => {
          const plus = stain.plus.find(candidate => candidate.id === plusId);
          if (plus) plus.amount = amount;
        }),
      setPlusUnit: (stainId, plusId, unit) =>
        updateStain(stainId, stain => {
          const plus = stain.plus.find(candidate => candidate.id === plusId);
          if (plus) plus.unit = unit;
        }),
      removePlus: (stainId, plusId) =>
        updateStain(stainId, stain => {
          stain.plus = stain.plus.filter(candidate => candidate.id !== plusId);
        }),
      setPanelBuffer: materialId =>
        updatePanel(panel => {
          if (materialId) panel.buffer = materialId;
          else delete panel.buffer;
        }),
      createPanelBuffer: (text, known) =>
        updateProtocol(draft => {
          const material = ensureGuessed(draft, text, known);
          const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
          if (panel) panel.buffer = material.id;
        }),
      setMixBuffer: (stainIds, staining, materialId) =>
        updatePanel(panel => setStainBuffers(panel, stainIds, staining, materialId)),
      createMixBuffer: (stainIds, staining, text, known) =>
        updateProtocol(draft => {
          const material = ensureGuessed(draft, text, known);
          const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
          if (panel) setStainBuffers(panel, stainIds, staining, material.id);
        }),
    };
  }, [panelId, pageId, memory, updateProtocol]);
}

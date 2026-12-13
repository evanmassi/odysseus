import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { defaultCardTitle } from '../cards/cardTypes';
import { closeCardsShowing } from '../cards/createCard';
import { fluorEmissionColor, type FluorCatalog } from '../fluors/fluorCatalog';
import { createId } from '../ids/createId';
import { ANTIBODY_GROUP, CONJUGATE_FIELD, materialFields } from '../materials/materialCatalog';
import { type MaterialKnowledge } from '../materials/materialGuesser';
import { applyMaterialType, materialFromName } from '../materials/materialItems';
import { materialsById } from '../materials/materialLookup';
import { unpaintStains } from '../plateMap/stainSide';

import { markerAmount, type MarkerAmount } from './markerAmount';
import { bestDetector, misplacementText, type Misplacement } from './markerPlacement';
import { filterCenter, wavelengthColor, wavelengthTone } from './wavelengthColor';

import type {
  LabMemory,
  FlowCytometryPanel,
  Cytometer,
  MaterialItem,
  Protocol,
  Stain,
} from '@odysseus/shared-schemas';

type PanelRow = FlowCytometryPanel['markers'][number];
type Detector = Cytometer['lasers'][number]['detectors'][number];

export interface PanelMarker {
  row: PanelRow;
  material: MaterialItem | undefined;
  markerKey: string;
  markerName: string;
  fluor: string;
  isFluorEditable: boolean;
  clone: string;
  isotype: string;
  amount: MarkerAmount | undefined;
  sharesDetectorWith: string[];
  misplacement: Misplacement | undefined;
  fluorColor: string | undefined;
  secondary: PanelSecondary | undefined;
}

interface PanelSecondary {
  material: MaterialItem | undefined;
  staining: string;
  amount: MarkerAmount | undefined;
}

export interface DosedRow {
  id: string;
  materialId: string;
  staining: string;
  stainedWith: string;
}

export const SECONDARY_STAINING = 'Secondary';
const SECONDARY_TYPE = 'Secondary reagent';

export const secondaryRowId = (rowId: string): string => `${rowId}:secondary`;

export const dosedRows = (panel: FlowCytometryPanel): DosedRow[] =>
  panel.markers.flatMap(row => [
    { id: row.id, materialId: row.materialId, staining: row.staining, stainedWith: row.id },
    ...(row.secondary
      ? [
          {
            id: secondaryRowId(row.id),
            materialId: row.secondary.materialId,
            staining: row.secondary.staining,
            stainedWith: row.id,
          },
        ]
      : []),
  ]);

export interface DetectorSlot {
  detector: Detector;
  color: string;
  markers: PanelMarker[];
}

export interface LaserGroup {
  name: string;
  nm: number;
  color: string;
  tone: string;
  slots: DetectorSlot[];
}

export interface PanelLayout {
  lasers: LaserGroup[];
  unplaced: PanelMarker[];
  detectorConflictCount: number;
  misplacedCount: number;
}

const MARKER_KEYS = ['target', 'specificity', 'target-species-and-isotype'];
const NON_MARKER_TYPES = new Set(['Fc block', 'Beads']);
const MARKER_FALLBACK_TYPE = 'Antibody';
const SURFACE_STAINING = 'Surface';
export const STAININGS = [
  'Viability',
  'Fc block',
  SURFACE_STAINING,
  SECONDARY_STAINING,
  'Intracellular',
] as const;

const hasField = (item: MaterialItem, key: string) =>
  materialFields(item).some(definition => definition.key === key);

export const markerFluor = (item: MaterialItem): string =>
  hasField(item, CONJUGATE_FIELD) ? (item.values[CONJUGATE_FIELD] ?? '').trim() : item.name.trim();

function readMarker(
  row: PanelRow,
  byId: ReadonlyMap<string, MaterialItem>,
  cytometer: Cytometer | undefined,
  catalog: FluorCatalog
): PanelMarker {
  const material = byId.get(row.materialId);
  const secondaryMaterial = row.secondary && byId.get(row.secondary.materialId);
  const secondary = row.secondary && {
    material: secondaryMaterial,
    staining: row.secondary.staining,
    amount: secondaryMaterial && markerAmount(secondaryMaterial),
  };
  const value = (key: string) => (material?.values[key] ?? '').trim();
  const markerKey =
    (material && MARKER_KEYS.find(key => hasField(material, key))) ?? MARKER_KEYS[0];
  const isFluorEditable = !secondary && (!material || hasField(material, CONJUGATE_FIELD));
  const fluorSource = secondary ? secondaryMaterial : material;
  const fluor = fluorSource ? markerFluor(fluorSource) : '';
  return {
    row,
    material,
    markerKey,
    markerName: value(markerKey),
    fluor,
    isFluorEditable,
    clone: value('clone'),
    isotype: value('isotype'),
    amount: material && markerAmount(material),
    sharesDetectorWith: [],
    misplacement: cytometer && misplacementText(cytometer, catalog, fluor, row.detectorId),
    fluorColor: fluorEmissionColor(catalog, fluor),
    secondary,
  };
}

const markerLabel = (marker: PanelMarker) =>
  [marker.fluor, marker.markerName, marker.material?.name.trim()].find(Boolean) ?? 'another marker';

export const newFlowCytometryPanel = (): FlowCytometryPanel => ({
  id: createId(),
  title: defaultCardTitle('flowCytometryPanel'),
  markers: [],
  stains: [],
});

export function removeFlowCytometryPanel(
  draft: Pick<Protocol, 'flowCytometryPanels' | 'plateMaps' | 'cards'>,
  panelId: string
): void {
  const panel = draft.flowCytometryPanels.find(candidate => candidate.id === panelId);
  if (!panel) return;
  unpaintStains(draft.plateMaps, new Set(panel.stains.map(stain => stain.id)));
  draft.flowCytometryPanels = draft.flowCytometryPanels.filter(other => other !== panel);
  closeCardsShowing(draft, panelId);
}

export function panelLayout(
  panel: FlowCytometryPanel,
  materials: readonly MaterialItem[],
  catalog: FluorCatalog
): PanelLayout {
  const byId = materialsById(materials);
  const markers = panel.markers.map(row => readMarker(row, byId, panel.cytometer, catalog));
  const placed = new Set<PanelMarker>();
  const lasers = (panel.cytometer?.lasers ?? []).map(laser => ({
    name: laser.name,
    nm: laser.nm,
    color: wavelengthColor(laser.nm),
    tone: wavelengthTone(laser.nm),
    slots: laser.detectors.map(detector => {
      const inSlot = markers.filter(marker => marker.row.detectorId === detector.id);
      inSlot.forEach(marker => {
        placed.add(marker);
        marker.sharesDetectorWith = inSlot.filter(other => other !== marker).map(markerLabel);
      });
      return { detector, color: wavelengthColor(filterCenter(detector.filter)), markers: inSlot };
    }),
  }));
  const detectorConflictCount = lasers
    .flatMap(laser => laser.slots)
    .filter(slot => slot.markers.length > 1).length;
  return {
    lasers,
    unplaced: markers.filter(marker => !placed.has(marker)),
    detectorConflictCount,
    misplacedCount: markers.filter(marker => marker.misplacement?.detectorId).length,
  };
}

export const markerCandidates = (
  panel: FlowCytometryPanel,
  materials: readonly MaterialItem[]
): MaterialItem[] => {
  const onPanel = new Set(panel.markers.map(row => row.materialId));
  return materials.filter(
    item =>
      item.group === ANTIBODY_GROUP &&
      !NON_MARKER_TYPES.has(item.type) &&
      !onPanel.has(item.id) &&
      Boolean(markerFluor(item))
  );
};

export const secondaryCandidates = (materials: readonly MaterialItem[]): MaterialItem[] =>
  materials.filter(
    item =>
      item.group === ANTIBODY_GROUP && item.type === SECONDARY_TYPE && Boolean(markerFluor(item))
  );

export function panelStainings(panel: FlowCytometryPanel): string[] {
  const spellings = new Map<string, string>();
  const inUse = [...dosedRows(panel), ...panel.stains.flatMap(stain => stain.plus)];
  for (const staining of [...inUse.map(entry => entry.staining), ...STAININGS]) {
    const key = normalizeMaterialKey(staining);
    if (key && !spellings.has(key)) spellings.set(key, staining.trim());
  }
  const listed = STAININGS.map(normalizeMaterialKey);
  const order = (key: string) => (listed.includes(key) ? listed.indexOf(key) : listed.length);
  return [...spellings].sort(([a], [b]) => order(a) - order(b)).map(([, spelling]) => spelling);
}

export function reagentStaining(
  panel: FlowCytometryPanel,
  plus: Stain['plus'],
  material: MaterialItem,
  ownStaining: string | undefined
): string {
  const stainings = panelStainings(panel);
  const stainingNamed = (name: string | undefined) => {
    const key = normalizeMaterialKey(name ?? '');
    return stainings.find(staining => normalizeMaterialKey(staining) === key);
  };
  const guessed = stainingNamed(material.type) ?? stainingNamed(material.values['target']);
  const isAlreadyThere = plus.some(
    entry => entry.materialId === material.id && stainingNamed(entry.staining) === guessed
  );
  return (
    (isAlreadyThere ? undefined : guessed) ??
    stainingNamed(ownStaining ?? SURFACE_STAINING) ??
    SURFACE_STAINING
  );
}

export function bestDetectorId(
  panel: FlowCytometryPanel,
  material: MaterialItem,
  catalog: FluorCatalog
): string | undefined {
  const fluor = catalog.find(markerFluor(material));
  return panel.cytometer && fluor && bestDetector(panel.cytometer, fluor)?.detector.id;
}

export const newMarkerDetectorId = (
  panel: FlowCytometryPanel,
  material: MaterialItem,
  catalog: FluorCatalog,
  chosenId: string
): string =>
  (panel.cytometer?.kind === 'spectral' ? bestDetectorId(panel, material, catalog) : undefined) ??
  chosenId;

export const dilutionFactor = (typed: string): string => typed.replace(/^\s*1\s*:\s*/, '');

export const firstOpenDetector = (laser: LaserGroup): string | undefined =>
  (laser.slots.find(slot => !slot.markers.length) ?? laser.slots[0])?.detector.id;

export function newMarkerMaterial(
  text: string,
  known: MaterialKnowledge,
  memory: LabMemory
): MaterialItem {
  const item = materialFromName(text, known, memory);
  if (item.group !== ANTIBODY_GROUP || NON_MARKER_TYPES.has(item.type)) {
    applyMaterialType(item, ANTIBODY_GROUP, MARKER_FALLBACK_TYPE, memory);
  }
  return item;
}

export function newSecondaryMaterial(
  text: string,
  known: MaterialKnowledge,
  memory: LabMemory
): MaterialItem {
  const item = materialFromName(text, known, memory);
  if (item.group !== ANTIBODY_GROUP || item.type !== SECONDARY_TYPE) {
    applyMaterialType(item, ANTIBODY_GROUP, SECONDARY_TYPE, memory);
  }
  return item;
}

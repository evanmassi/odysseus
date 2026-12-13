import { useCallback, useMemo } from 'react';

import { HeaderStrip, PanelEmptyState, Select, Tooltip } from '@shared/ui';

import { useFluorCatalog } from '../../../../hooks/useFluorCatalog';
import { useWorkbenchData } from '../../../../hooks/useWorkbenchSlice';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { BUILT_IN_CYTOMETERS } from '../../../../utils/flowCytometry/cytometerCatalog';
import {
  stainAmountId,
  stainSampleNouns,
} from '../../../../utils/flowCytometry/flowCytometryNames';
import {
  panelLayout,
  markerCandidates,
  dosedRows,
  markerFluor,
  panelStainings,
  secondaryCandidates,
  secondaryRowId,
} from '../../../../utils/flowCytometry/flowCytometryPanel';
import { bestDetector, markerCandidatesOn } from '../../../../utils/flowCytometry/markerPlacement';
import { calculationAnswerText } from '../../../../utils/formulas/nameDisplay';
import {
  displayNameOf,
  goneFromMaterials,
  listedMaterials,
} from '../../../../utils/materials/materialLookup';
import { stainedPlaces, stainedSampleCounts } from '../../../../utils/plateMap/stainSide';
import {
  ANTIBODY_DILUTION,
  perLabwareKind,
  VOLUME_PER_WELL,
  WELLS,
} from '../../../../utils/terms/termList';
import { lowerLead } from '../../../../utils/values/valueNames';
import { CARD_ICONS } from '../../board/cardIcons';
import { materialPickOption } from '../../board/materialPickOption';

import {
  FLOW_CYTOMETRY_CELL,
  FLOW_CYTOMETRY_HEAD_CELL,
  FLOW_CYTOMETRY_NUMBER_HEAD_CELL,
  LASER_HEAD_CELL,
} from './flowCytometryTableStyles';
import { useFlowCytometryActions } from './useFlowCytometryActions';
import { WorkbenchFlowCytometryDetectorCells } from './WorkbenchFlowCytometryDetectorCells';
import { WorkbenchFlowCytometryDetectorPicker } from './WorkbenchFlowCytometryDetectorPicker';
import { WorkbenchFlowCytometryLaserGroup } from './WorkbenchFlowCytometryLaserGroup';
import {
  WorkbenchFlowCytometryMarkerRow,
  type SecondaryPick,
  type StainAmount,
} from './WorkbenchFlowCytometryMarkerRow';
import { WorkbenchFlowCytometryMixes } from './WorkbenchFlowCytometryMixes';
import { WorkbenchFlowCytometryPeakMap } from './WorkbenchFlowCytometryPeakMap';
import { WorkbenchFlowCytometryStains } from './WorkbenchFlowCytometryStains';
import { WorkbenchFlowCytometryUsageBar } from './WorkbenchFlowCytometryUsageBar';

import type { FlowCytometryPanel } from '@odysseus/shared-schemas';

interface WorkbenchFlowCytometryPanelProps {
  panel: FlowCytometryPanel;
  pageId: string;
}

const NUMBER_HEAD_CELL = `w-24 ${FLOW_CYTOMETRY_NUMBER_HEAD_CELL}`;
const COLUMNS_BESIDE_AMOUNTS = 10;

export function WorkbenchFlowCytometryPanel({ panel, pageId }: WorkbenchFlowCytometryPanelProps) {
  const actions = useFlowCytometryActions(panel.id, pageId);
  const materialList = useWorkbenchStore(state => state.protocol.materials);
  const materials = useMemo(() => listedMaterials({ materials: materialList }), [materialList]);
  const goneNote = useCallback(
    (materialId: string) => goneFromMaterials(materialList.items, materialId),
    [materialList]
  );
  const catalog = useFluorCatalog();
  const layout = useMemo(() => panelLayout(panel, materials, catalog), [panel, materials, catalog]);
  const stainings = useMemo(() => panelStainings(panel), [panel]);
  const plateMaps = useWorkbenchStore(state => state.protocol.plateMaps);
  const stainPlaces = useMemo(() => stainedPlaces(plateMaps), [plateMaps]);
  const samples = useMemo(() => stainedSampleCounts(plateMaps), [plateMaps]);
  const amountNouns = useMemo(() => stainSampleNouns(panel.stains, samples), [panel, samples]);
  const amountEntries = useWorkbenchData(state =>
    dosedRows(panel).map((row): [string, StainAmount[]] => [
      row.id,
      amountNouns.map((noun): StainAmount => {
        const id = stainAmountId(row, noun);
        const result = state.board.results.get(id);
        if (result?.status === 'ok')
          return { text: calculationAnswerText(result, state.board.ids.get(id)?.name ?? '') };
        if (result?.status === 'error') return { problem: result.message };
        return { problem: `Not stained in ${lowerLead(perLabwareKind(WELLS, noun).word)}` };
      }),
    ])
  );
  const amounts = useMemo(() => new Map(amountEntries), [amountEntries]);
  const secondaryPick = useMemo(
    (): SecondaryPick => ({
      options: secondaryCandidates(materials).map(materialPickOption),
      detectorFor: material => {
        const fluor = catalog.find(markerFluor(material));
        return panel.cytometer && fluor && bestDetector(panel.cytometer, fluor)?.detector.id;
      },
    }),
    [materials, catalog, panel.cytometer]
  );
  const candidates = useMemo(
    () =>
      panel.cytometer
        ? markerCandidatesOn(
            panel.cytometer,
            catalog,
            markerCandidates(panel, materials).map(item => ({
              materialId: item.id,
              name: displayNameOf(item),
              fluor: markerFluor(item),
            }))
          )
        : [],
    [panel, materials, catalog]
  );
  const detectorOptions = useMemo(
    () =>
      layout.lasers.flatMap(laser =>
        laser.slots.map(slot => ({
          value: slot.detector.id,
          label: `${slot.detector.id} · ${slot.detector.filter}`,
          group: laser.name,
        }))
      ),
    [layout]
  );
  const cytometerOptions = BUILT_IN_CYTOMETERS.map(cytometer => ({
    value: cytometer.name,
    label: cytometer.name,
  }));
  const cytometer = panel.cytometer;
  const isSpectral = cytometer?.kind === 'spectral';

  return (
    <div className="flex flex-col gap-3 px-3 pb-3">
      <HeaderStrip className="-mx-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 text-body-sm text-muted-foreground">
        <Select
          size="xs"
          fitsWidestOption
          value={cytometer?.name ?? null}
          placeholder="Pick the cytometer"
          options={
            cytometer && !cytometerOptions.some(option => option.value === cytometer.name)
              ? [{ value: cytometer.name, label: cytometer.name }, ...cytometerOptions]
              : cytometerOptions
          }
          aria-label="Cytometer"
          onChange={name => actions.pickCytometer(String(name))}
        />
        {layout.detectorConflictCount > 0 && (
          <span className="text-danger-text">
            {layout.detectorConflictCount}{' '}
            {layout.detectorConflictCount === 1 ? 'detector holds' : 'detectors hold'} more than one
            marker
          </span>
        )}
        {layout.misplacedCount > 0 && (
          <span className="text-warning-text">
            {layout.misplacedCount}{' '}
            {layout.misplacedCount === 1 ? 'marker would work' : 'markers would work'} better on
            another detector
          </span>
        )}
        {cytometer && <WorkbenchFlowCytometryUsageBar layout={layout} isSpectral={isSpectral} />}
      </HeaderStrip>

      {!cytometer ? (
        <PanelEmptyState
          icon={CARD_ICONS.flowCytometryPanel}
          message="Pick the cytometer above"
          description="Its lasers and detectors become the rows"
        />
      ) : (
        <>
          {isSpectral && <WorkbenchFlowCytometryPeakMap lasers={layout.lasers} />}
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-y-1">
              <thead>
                <tr>
                  <th className={LASER_HEAD_CELL}>Laser</th>
                  <th className={FLOW_CYTOMETRY_HEAD_CELL}>
                    {isSpectral ? 'Peak detector' : 'Detector'}
                  </th>
                  <th className={FLOW_CYTOMETRY_HEAD_CELL}>Filter</th>
                  <th className={FLOW_CYTOMETRY_HEAD_CELL}>Fluor</th>
                  <th className={FLOW_CYTOMETRY_HEAD_CELL}>Marker</th>
                  <th className={FLOW_CYTOMETRY_HEAD_CELL}>Clone</th>
                  <th className={FLOW_CYTOMETRY_HEAD_CELL}>Isotype</th>
                  <th className={FLOW_CYTOMETRY_HEAD_CELL}>
                    <Tooltip content="The staining step the marker goes in. Each step gets its own mix">
                      <span>Staining</span>
                    </Tooltip>
                  </th>
                  <th className={NUMBER_HEAD_CELL}>{ANTIBODY_DILUTION.word}</th>
                  {amountNouns.map(noun => (
                    <th key={noun} className={NUMBER_HEAD_CELL}>
                      {perLabwareKind(VOLUME_PER_WELL, noun).word}
                    </th>
                  ))}
                  <th className={FLOW_CYTOMETRY_HEAD_CELL} />
                </tr>
              </thead>
              {layout.lasers.map(laser => (
                <WorkbenchFlowCytometryLaserGroup
                  key={laser.name}
                  laser={laser}
                  isSpectral={isSpectral}
                  detectorOptions={detectorOptions}
                  candidates={candidates}
                  stainings={stainings}
                  amounts={amounts}
                  secondaryPick={secondaryPick}
                  goneFromMaterials={goneNote}
                  amountColumnCount={amountNouns.length}
                  actions={actions}
                />
              ))}
              {layout.unplaced.length > 0 && (
                <tbody>
                  <tr>
                    <td
                      colSpan={COLUMNS_BESIDE_AMOUNTS + amountNouns.length}
                      className={`${FLOW_CYTOMETRY_CELL} text-warning-text`}
                    >
                      Not on this cytometer: pick a detector for each
                    </td>
                  </tr>
                  {layout.unplaced.map(marker => (
                    <WorkbenchFlowCytometryMarkerRow
                      key={marker.row.id}
                      marker={marker}
                      color={undefined}
                      lead={<td className={FLOW_CYTOMETRY_CELL} />}
                      conflictWording=""
                      detectorCell={
                        <WorkbenchFlowCytometryDetectorCells
                          detector={undefined}
                          picker={
                            <WorkbenchFlowCytometryDetectorPicker
                              value={null}
                              placeholder={marker.row.detectorId}
                              options={detectorOptions}
                              label={`Detector for ${marker.material?.name ?? 'this marker'}`}
                              onPick={detectorId =>
                                actions.changeRow(marker.row.id, { detectorId })
                              }
                            />
                          }
                        />
                      }
                      stainings={stainings}
                      amounts={amounts.get(marker.row.id) ?? []}
                      secondaryAmounts={amounts.get(secondaryRowId(marker.row.id)) ?? []}
                      secondaryPick={secondaryPick}
                      goneFromMaterials={goneNote}
                      subLead={<td className={FLOW_CYTOMETRY_CELL} />}
                      actions={actions}
                    />
                  ))}
                </tbody>
              )}
            </table>
          </div>
          <WorkbenchFlowCytometryStains
            panel={panel}
            layout={layout}
            materials={materials}
            goneFromMaterials={goneNote}
            stainPlaces={stainPlaces}
            stainings={stainings}
            actions={actions}
          />
          <WorkbenchFlowCytometryMixes
            panel={panel}
            layout={layout}
            samples={samples}
            materials={materials}
            pageId={pageId}
            actions={actions}
          />
        </>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';

import { HeaderStrip, PanelEmptyState, Tab, Tooltip } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useMaterialKnowledge } from '../../../../hooks/useMaterialKnowledge';
import { usePlateSwatches } from '../../../../hooks/usePlateSwatches';
import { useShowTarget } from '../../../../hooks/useShowTarget';
import { useProtocolOutsidePages } from '../../../../hooks/useWorkbenchSlice';
import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { ownDiluent, runDiluents } from '../../../../utils/dilutions/dilutionDiluents';
import {
  recordOnMaterial,
  setDilutionDefault,
  setSharedPrepValue,
} from '../../../../utils/dilutions/dilutionEdits';
import { dilutionDefaults, dilutionPrep } from '../../../../utils/dilutions/dilutionPrep';
import {
  dilutionRuns,
  isDilutionRun,
  type DilutionRun,
} from '../../../../utils/dilutions/dilutionRuns';
import { STOCK_FIELD, WEIGHT_FIELD } from '../../../../utils/dilutions/dilutionStock';
import { seriesRowView } from '../../../../utils/dilutions/seriesNumbers';
import { readReference, referenceText } from '../../../../utils/formulas/nameReferences';
import { materialGroup } from '../../../../utils/materials/materialCatalog';
import { ensureMaterial, materialCreator } from '../../../../utils/materials/materialItems';
import { listedMaterials, materialNamed } from '../../../../utils/materials/materialLookup';
import {
  removeSeriesEverywhere,
  setPrepSetting,
  startSeries,
} from '../../../../utils/plateMap/seriesEdits';
import { assaySetupTitleOf } from '../../../../utils/values/valueNames';
import {
  seriesTopUnits,
  writeValueSource,
  writeValueSourceUnit,
} from '../../../../utils/values/valueSources';
import { CARD_ICONS } from '../../board/cardIcons';
import { materialPickOption } from '../../board/materialPickOption';
import { WorkbenchMaterialSelector } from '../../board/WorkbenchMaterialSelector';
import { WorkbenchSetting, WorkbenchSettingControl } from '../../board/WorkbenchSetting';
import { WorkbenchTabStrip } from '../../board/WorkbenchTabStrip';
import { WorkbenchIndicatorSwatch } from '../plateMap/WorkbenchIndicatorSwatch';

import { WorkbenchDilutionDiluentField } from './WorkbenchDilutionDiluentField';
import { PLAIN_RAIL, WorkbenchDilutionSeriesSection } from './WorkbenchDilutionSeriesSection';

import type { DilutionDefaultKey } from '../../../../utils/dilutions/dilutionPrep';
import type { PlateSwatch } from '../../../../utils/plateMap/plateSwatches';
import type { MaterialItem, Protocol, ProtocolCard } from '@odysseus/shared-schemas';

const ALL_SERIES = 'all';
const DILUENT_GROUPS: ReadonlySet<string> = new Set(['media']);
const DILUENT_HINT = 'e.g. medium';
const DEFAULT_PLACEHOLDERS: Readonly<Record<DilutionDefaultKey, string | undefined>> = {
  totalWellVolume: undefined,
  volumePerWell: undefined,
  extra: 'none',
  roundTo: '5',
};

type DiluentWrite = (draft: Protocol, diluent: string) => void;

const writeProtocolDiluent: DiluentWrite = (draft, diluent) => {
  draft.diluent = diluent;
};

const writeRunDiluent =
  (run: DilutionRun): DiluentWrite =>
  (draft, diluent) => {
    for (const seriesId of run.seriesIds) setPrepSetting(draft, seriesId, 'diluent', diluent);
  };

const diluentLink = (material: MaterialItem) =>
  referenceText({ name: material.name.trim(), id: material.id });

interface WorkbenchDilutionsPanelProps {
  card: Extract<ProtocolCard, { type: 'dilutions' }>;
}

export function WorkbenchDilutionsPanel({ card }: WorkbenchDilutionsPanelProps) {
  const protocol = useProtocolOutsidePages();
  const board = useWorkbenchStore(state => state.board);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const memory = useMaterialMemoryStore(state => state.memory);
  const swatchOf = usePlateSwatches();
  const runs = useMemo(
    () => dilutionRuns(protocol).filter(run => isDilutionRun(run, board)),
    [protocol, board]
  );
  const unlistedSubjects = useMemo(
    () =>
      runs
        .map(run => run.subject)
        .filter(subject => subject.trim() && !materialNamed(protocol, subject)),
    [runs, protocol]
  );
  const known = useMaterialKnowledge(unlistedSubjects);
  const indicatorOf = (run: DilutionRun): PlateSwatch =>
    swatchOf(run.subject) ?? { color: run.color ?? PLAIN_RAIL, kind: 'fill' };
  const diluents = runDiluents(runs, protocol.diluent);
  const diluentOptions = useMemo(
    () =>
      listedMaterials(protocol)
        .sort((a, b) => Number(DILUENT_GROUPS.has(b.group)) - Number(DILUENT_GROUPS.has(a.group)))
        .map(item => ({ ...materialPickOption(item), group: materialGroup(item.group).label })),
    [protocol]
  );
  const [shownKey, setShownKey] = useState(ALL_SERIES);
  const [removing, setRemoving] = useState<DilutionRun>();
  const showTarget = useShowTarget();
  const firstPlateMapId = protocol.plateMaps[0]?.id;
  const materialOptions = useMemo(
    () =>
      listedMaterials(protocol).map(item => ({
        ...materialPickOption(item),
        group: materialGroup(item.group).label,
      })),
    [protocol]
  );
  const shown = runs.find(run => run.key === shownKey);
  const isShowingAll = !shown;

  const diluentIdOf = (saved: string) => {
    const { name, id } = readReference(saved);
    return id ?? (name ? materialNamed(protocol, name)?.id : undefined);
  };

  const diluentField = (
    saved: string,
    placeholder: string,
    write: DiluentWrite,
    clearLabel: string
  ) => (
    <WorkbenchDilutionDiluentField
      materialId={diluentIdOf(saved)}
      placeholder={placeholder}
      options={diluentOptions}
      clear={
        saved.trim()
          ? { label: clearLabel, onClear: () => updateProtocol(draft => write(draft, '')) }
          : undefined
      }
      onPick={materialId =>
        updateProtocol(draft => {
          const material = listedMaterials(draft).find(item => item.id === materialId);
          if (material) write(draft, diluentLink(material));
        })
      }
      onCreate={(name, typedKnown) =>
        updateProtocol(draft => {
          const createMaterial = materialCreator(draft, typedKnown, memory);
          write(draft, diluentLink(ensureMaterial(draft, name.trim(), createMaterial, card.page)));
        })
      }
    />
  );

  const showSeries = (seriesId: string) => setShownKey(runs.length ? seriesId : ALL_SERIES);
  const newDilution = (
    <WorkbenchMaterialSelector
      isButton
      label="Add dilution"
      newLabel="New material…"
      example="Drug X"
      options={materialOptions}
      onPick={materialId => {
        let seriesId = '';
        updateProtocol(draft => {
          seriesId = startSeries(draft, materialId);
        });
        showSeries(seriesId);
      }}
      onCreate={(text, typedKnown) => {
        let seriesId = '';
        updateProtocol(draft => {
          const createMaterial = materialCreator(draft, typedKnown, memory);
          seriesId = startSeries(draft, ensureMaterial(draft, text, createMaterial, card.page).id);
        });
        showSeries(seriesId);
      }}
    />
  );
  const removeDialog = (
    <ConfirmDialog
      isOpen={!!removing}
      variant="danger"
      title="Remove dilution"
      message={`The ${removing?.subject.trim() ? removing.subject : 'unnamed'} dilution is permanently removed${removing?.members.length ? ', along with its wells on the plate' : ''}.`}
      confirmText="Remove"
      onConfirm={() => {
        if (removing) updateProtocol(draft => removeSeriesEverywhere(draft, removing.seriesIds));
        setShownKey(ALL_SERIES);
        setRemoving(undefined);
      }}
      onCancel={() => setRemoving(undefined)}
    />
  );

  const hasTabs = runs.length > 1;
  const header = hasTabs && (
    <HeaderStrip className="-mx-4 flex items-center gap-3 px-4">
      <WorkbenchTabStrip
        value={isShowingAll ? ALL_SERIES : shownKey}
        ids={[ALL_SERIES, ...runs.map(run => run.key)]}
        onChange={setShownKey}
      >
        <Tab id={ALL_SERIES}>All</Tab>
        {runs.map(run => (
          <Tab key={run.key} id={run.key}>
            <span className="mr-1.5 inline-flex align-middle">
              <WorkbenchIndicatorSwatch swatch={indicatorOf(run)} />
            </span>
            {run.subject || 'Unnamed treatment'}
          </Tab>
        ))}
      </WorkbenchTabStrip>
    </HeaderStrip>
  );

  if (!runs.length) {
    return (
      <div className="px-4 pb-4 pt-5">
        <PanelEmptyState
          icon={CARD_ICONS.dilutions}
          message="Add a dilution series"
          description="Or assign one to the plate map"
          actions={newDilution}
        />
      </div>
    );
  }

  const assaySetupTitle = assaySetupTitleOf(protocol);
  const everyDilution = (
    <div className="flex flex-wrap gap-x-7 gap-y-2 border-b border-line-soft pb-3">
      {dilutionDefaults(protocol, board).map(setting => (
        <WorkbenchSetting key={setting.key} label={setting.label} unit={setting.unit}>
          <Tooltip
            content={`Every dilution uses this unless it sets its own. Kept in ${assaySetupTitle} in Values.`}
          >
            <span className="inline-flex">
              <WorkbenchSettingControl
                label={setting.label}
                setting={setting}
                placeholder={DEFAULT_PLACEHOLDERS[setting.key]}
                onChange={value =>
                  updateProtocol(draft => setDilutionDefault(draft, setting, value, card.page))
                }
              />
            </span>
          </Tooltip>
        </WorkbenchSetting>
      ))}
      {diluentField(protocol.diluent, DILUENT_HINT, writeProtocolDiluent, 'No diluent')}
    </div>
  );

  return (
    <div className={`flex flex-col gap-4 px-4 pb-4 ${hasTabs ? '' : 'pt-5'}`}>
      {header}
      {everyDilution}
      {runs.map(run => {
        if (!isShowingAll && run !== shown) return null;
        const prep = dilutionPrep(run, protocol, board, diluents.get(run.key) ?? '');
        return (
          <WorkbenchDilutionSeriesSection
            key={run.key}
            id={`${card.id}-${run.key}`}
            subject={run.subject}
            places={run.places.length > 1 ? run.places : []}
            color={run.color}
            swatch={indicatorOf(run)}
            prep={prep}
            diluentField={diluentField(
              ownDiluent(run),
              readReference(protocol.diluent).name || DILUENT_HINT,
              writeRunDiluent(run),
              "Use the card's diluent"
            )}
            onSharedChange={(field, value) =>
              updateProtocol(draft => setSharedPrepValue(draft, run, field, value, card.page))
            }
            onRoundToChange={value =>
              updateProtocol(draft =>
                writeValueSource(draft, { kind: 'roundTo', seriesIds: run.seriesIds }, value)
              )
            }
            seriesRow={seriesRowView(run, board)}
            topUnits={seriesTopUnits(protocol, run.series)}
            plateNames={run.places}
            assaySetupTitle={assaySetupTitle}
            isPainted={run.members.length > 0}
            onSeriesChange={(field, value) =>
              updateProtocol(draft =>
                writeValueSource(draft, { kind: 'series', seriesIds: run.seriesIds, field }, value)
              )
            }
            onTopUnitChange={unit =>
              updateProtocol(draft =>
                writeValueSourceUnit(
                  draft,
                  { kind: 'series', seriesIds: run.seriesIds, field: 'top' },
                  unit
                )
              )
            }
            onRemove={() => setRemoving(run)}
            onPutOnPlate={
              firstPlateMapId
                ? () => showTarget({ type: 'plateMap', shows: firstPlateMapId })
                : undefined
            }
            onStockSave={(value, unit) => {
              if (prep.kind !== 'ready' || prep.stock.kind !== 'ask') return;
              const field = prep.stock.need === 'weight' ? WEIGHT_FIELD : STOCK_FIELD;
              updateProtocol(draft =>
                recordOnMaterial(
                  draft,
                  run.subject,
                  field,
                  value,
                  unit,
                  materialCreator(draft, known, memory),
                  card.page
                )
              );
            }}
          />
        );
      })}
      <div className="flex justify-end">{newDilution}</div>
      {removeDialog}
    </div>
  );
}

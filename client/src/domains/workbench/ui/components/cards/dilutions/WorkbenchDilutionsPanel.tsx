import { useMemo, useState } from 'react';

import { HeaderStrip, PanelEmptyState, Tab, Tooltip } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useMaterialKnowledge } from '../../../../hooks/useMaterialKnowledge';
import { usePlateSwatches } from '../../../../hooks/usePlateSwatches';
import { useShowTarget } from '../../../../hooks/useShowTarget';
import { useProtocolOutsidePages } from '../../../../hooks/useWorkbenchSlice';
import { useLabMemoryStore } from '../../../../stores/labMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { ownDiluent, runDiluents } from '../../../../utils/dilutions/dilutionDiluents';
import {
  recordOnMaterial,
  setDilutionDefault,
  setSharedPrepValue,
} from '../../../../utils/dilutions/dilutionEdits';
import { dilutionGroups, type DilutionGroup } from '../../../../utils/dilutions/dilutionGroups';
import {
  dilutionDefaults,
  dilutionPrep,
  singleDilutionPrep,
} from '../../../../utils/dilutions/dilutionPrep';
import { STOCK_FIELD, WEIGHT_FIELD } from '../../../../utils/dilutions/dilutionStock';
import { seriesRowView } from '../../../../utils/dilutions/seriesNumbers';
import { singleDilutions } from '../../../../utils/dilutions/singleDilutions';
import { readReference, referenceText } from '../../../../utils/formulas/nameReferences';
import { materialGroup } from '../../../../utils/materials/materialCatalog';
import { ensureMaterial, materialCreator } from '../../../../utils/materials/materialItems';
import { listedMaterials, materialNamed } from '../../../../utils/materials/materialLookup';
import {
  diluteSeparately,
  diluteTogether,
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
import { WorkbenchIndicatorSwatch } from '../../board/WorkbenchIndicatorSwatch';
import { WorkbenchMaterialSelector } from '../../board/WorkbenchMaterialSelector';
import { WorkbenchSetting, WorkbenchSettingControl } from '../../board/WorkbenchSetting';
import { WorkbenchTabStrip } from '../../board/WorkbenchTabStrip';

import { WorkbenchDilutionDiluentField } from './WorkbenchDilutionDiluentField';
import { WorkbenchDilutionSeriesRow } from './WorkbenchDilutionSeriesRow';
import { PLAIN_RAIL, WorkbenchDilutionSeriesSection } from './WorkbenchDilutionSeriesSection';

import type { DilutionDefaultKey, DilutionPrep } from '../../../../utils/dilutions/dilutionPrep';
import type { DilutionRun } from '../../../../utils/dilutions/dilutionRuns';
import type { SeriesField } from '../../../../utils/dilutions/seriesNumbers';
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

const writeGroupDiluent =
  (group: DilutionGroup): DiluentWrite =>
  (draft, diluent) => {
    for (const seriesId of group.seriesIds) setPrepSetting(draft, seriesId, 'diluent', diluent);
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
  const memory = useLabMemoryStore(state => state.memory);
  const swatchOf = usePlateSwatches();
  const groups = useMemo(() => dilutionGroups(protocol, board), [protocol, board]);
  const singles = useMemo(() => singleDilutions(protocol), [protocol]);
  const unlistedSubjects = useMemo(
    () =>
      [...groups.flatMap(group => group.runs), ...singles]
        .map(made => made.subject)
        .filter(subject => subject.trim() && !materialNamed(protocol, subject)),
    [groups, singles, protocol]
  );
  const known = useMaterialKnowledge(unlistedSubjects);
  const indicatorOf = (made: Pick<DilutionRun, 'subject' | 'color'>): PlateSwatch =>
    swatchOf(made.subject) ?? { color: made.color ?? PLAIN_RAIL, kind: 'fill' };
  const tabs = [
    ...groups.map(group => ({
      key: group.key,
      subject: group.subject,
      swatches: group.runs.map(indicatorOf),
    })),
    ...singles.map(single => ({
      key: single.key,
      subject: single.name,
      swatches: [indicatorOf(single)],
    })),
  ];
  const diluents = runDiluents(
    groups.map(group => group.runs[0]),
    protocol.diluent
  );
  const diluentOptions = useMemo(
    () =>
      listedMaterials(protocol)
        .sort((a, b) => Number(DILUENT_GROUPS.has(b.group)) - Number(DILUENT_GROUPS.has(a.group)))
        .map(item => ({ ...materialPickOption(item), group: materialGroup(item.group).label })),
    [protocol]
  );
  const [shownKey, setShownKey] = useState(ALL_SERIES);
  const [removing, setRemoving] = useState<DilutionGroup>();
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
  const isShowingAll = !tabs.some(tab => tab.key === shownKey);
  const isShown = (key: string) => isShowingAll || key === shownKey;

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

  const showSeries = (seriesId: string) => setShownKey(tabs.length ? seriesId : ALL_SERIES);
  const saveStock = (prep: DilutionPrep, drugKey: string, value: string, unit: string) => {
    const drug = prep.kind === 'ready' ? prep.drugs.find(each => each.key === drugKey) : undefined;
    if (drug?.stock.kind !== 'ask') return;
    const field = drug.stock.need === 'weight' ? WEIGHT_FIELD : STOCK_FIELD;
    updateProtocol(draft =>
      recordOnMaterial(
        draft,
        drug.subject,
        field,
        value,
        unit,
        materialCreator(draft, known, memory),
        card.page
      )
    );
  };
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
      message={`The ${removing?.subject.trim() ? removing.subject : 'unnamed'} dilution is permanently removed${removing?.runs.some(run => run.members.length) ? ', along with its wells on the plate' : ''}.`}
      confirmText="Remove"
      onConfirm={() => {
        if (removing) updateProtocol(draft => removeSeriesEverywhere(draft, removing.seriesIds));
        setShownKey(ALL_SERIES);
        setRemoving(undefined);
      }}
      onCancel={() => setRemoving(undefined)}
    />
  );

  const hasTabs = tabs.length > 1;
  const header = hasTabs && (
    <HeaderStrip className="-mx-4 flex items-center gap-3 px-4">
      <WorkbenchTabStrip
        value={isShowingAll ? ALL_SERIES : shownKey}
        ids={[ALL_SERIES, ...tabs.map(tab => tab.key)]}
        onChange={setShownKey}
      >
        <Tab id={ALL_SERIES}>All</Tab>
        {tabs.map(tab => (
          <Tab key={tab.key} id={tab.key}>
            <span className="mr-1.5 inline-flex gap-1 align-middle">
              {tab.swatches.map((swatch, at) => (
                <WorkbenchIndicatorSwatch key={at} swatch={swatch} />
              ))}
            </span>
            {tab.subject || 'Unnamed treatment'}
          </Tab>
        ))}
      </WorkbenchTabStrip>
    </HeaderStrip>
  );

  if (!tabs.length) {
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
      {groups.map(group => {
        if (!isShown(group.key)) return null;
        const [lead] = group.runs;
        const isJoined = group.runs.length > 1;
        const prep = dilutionPrep(group, protocol, board, diluents.get(group.key) ?? '');
        const writeSeries = (seriesIds: string[], field: SeriesField, value: string) =>
          updateProtocol(draft =>
            writeValueSource(draft, { kind: 'series', seriesIds, field }, value)
          );
        return (
          <WorkbenchDilutionSeriesSection
            key={group.key}
            id={`${card.id}-${group.key}`}
            subject={group.subject}
            places={lead.places.length > 1 ? lead.places : []}
            color={lead.color}
            swatches={group.runs.map(indicatorOf)}
            prep={prep}
            diluentField={diluentField(
              ownDiluent(lead),
              readReference(protocol.diluent).name || DILUENT_HINT,
              writeGroupDiluent(group),
              "Use the card's diluent"
            )}
            onSharedChange={(field, value) =>
              updateProtocol(draft => setSharedPrepValue(draft, lead, field, value, card.page))
            }
            onRoundToChange={value =>
              updateProtocol(draft =>
                writeValueSource(draft, { kind: 'roundTo', seriesIds: group.seriesIds }, value)
              )
            }
            numbers={
              <WorkbenchDilutionSeriesRow
                view={seriesRowView(lead, board)}
                tops={group.runs.map(run => ({
                  key: run.key,
                  subject: run.subject,
                  swatch: isJoined ? indicatorOf(run) : undefined,
                  view: seriesRowView(run, board),
                  units: seriesTopUnits(protocol, run.series),
                }))}
                places={lead.places}
                assaySetupTitle={assaySetupTitle}
                onChange={(field, value) => writeSeries(group.seriesIds, field, value)}
                onTopChange={(key, value) => writeSeries([key], 'top', value)}
                onTopUnitChange={(key, unit) =>
                  updateProtocol(draft =>
                    writeValueSourceUnit(
                      draft,
                      { kind: 'series', seriesIds: [key], field: 'top' },
                      unit
                    )
                  )
                }
              />
            }
            isPainted={lead.members.length > 0}
            partners={group.partners.map(run => ({ key: run.key, subject: run.subject }))}
            issue={group.issue}
            onDiluteTogether={partnerKey =>
              updateProtocol(draft => diluteTogether(draft, group.key, partnerKey))
            }
            onDiluteSeparately={
              isJoined || group.issue
                ? () => updateProtocol(draft => diluteSeparately(draft, group.key))
                : undefined
            }
            onRemove={() => setRemoving(group)}
            onPutOnPlate={
              firstPlateMapId
                ? () => showTarget({ type: 'plateMap', shows: firstPlateMapId })
                : undefined
            }
            onStockSave={(drugKey, value, unit) => saveStock(prep, drugKey, value, unit)}
          />
        );
      })}
      {singles.map((single, at) => {
        if (!isShown(single.key)) return null;
        const prep = singleDilutionPrep(single, protocol, board, protocol.diluent);
        return (
          <WorkbenchDilutionSeriesSection
            key={single.key}
            id={`${card.id}-single-${at}`}
            subject={single.name}
            places={single.places.length > 1 ? single.places : []}
            color={single.color}
            swatches={[indicatorOf(single)]}
            prep={prep}
            diluentField={null}
            onSharedChange={(field, value) =>
              updateProtocol(draft => setSharedPrepValue(draft, single, field, value, card.page))
            }
            onRoundToChange={undefined}
            numbers={null}
            isPainted
            partners={[]}
            issue={undefined}
            onDiluteTogether={() => undefined}
            onDiluteSeparately={undefined}
            onRemove={undefined}
            onPutOnPlate={undefined}
            onStockSave={(drugKey, value, unit) => saveStock(prep, drugKey, value, unit)}
          />
        );
      })}
      <div className="flex justify-end">{newDilution}</div>
      {removeDialog}
    </div>
  );
}

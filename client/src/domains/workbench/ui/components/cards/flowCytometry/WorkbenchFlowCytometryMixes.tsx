import { Fragment, useMemo, type CSSProperties } from 'react';

import { SubsectionHeader, Tooltip, type SelectOption } from '@shared/ui';

import { useWorkbenchData } from '../../../../hooks/useWorkbenchSlice';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { panelMixes } from '../../../../utils/flowCytometry/flowCytometryMixes';
import {
  mixSheet,
  type MarkerLook,
  type MixSheetMix,
  type SheetAnswer,
} from '../../../../utils/flowCytometry/flowCytometryMixSheet';
import {
  secondaryRowId,
  type PanelLayout,
} from '../../../../utils/flowCytometry/flowCytometryPanel';
import { AMOUNT_FIELD } from '../../../../utils/materials/materialCatalog';
import { EXTRA, MIX_VOLUME_PER_WELL, type SampleNoun } from '../../../../utils/terms/termList';
import { findTerm } from '../../../../utils/terms/termLookup';
import { GENERAL } from '../../../../utils/values/valueNames';
import { settingOf, writeSetting, type Setting } from '../../../../utils/values/valueSettings';
import { materialPickOption } from '../../board/materialPickOption';
import { SECTION_RULE } from '../../board/sectionRuleClass';
import { WorkbenchMaterialSelector } from '../../board/WorkbenchMaterialSelector';
import { WorkbenchSetting, WorkbenchSettingControl } from '../../board/WorkbenchSetting';

import {
  FLOW_CYTOMETRY_CELL,
  FLOW_CYTOMETRY_HEAD_CELL,
  FLOW_CYTOMETRY_NUMBER_HEAD_CELL,
  FLUOR_SQUARE,
  stepColor,
} from './flowCytometryTableStyles';
import { WorkbenchFlowCytometryAmountField } from './WorkbenchFlowCytometryAmountField';

import type { FlowCytometryActions } from './useFlowCytometryActions';
import type { FlowCytometryPanel, MaterialItem } from '@odysseus/shared-schemas';

interface WorkbenchFlowCytometryMixesProps {
  panel: FlowCytometryPanel;
  layout: PanelLayout;
  samples: ReadonlyMap<string, ReadonlyMap<SampleNoun, number>>;
  materials: readonly MaterialItem[];
  pageId: string;
  actions: FlowCytometryActions;
}

const STAINING_VOLUME_UNIT = 'µL';
const COLUMN_COUNT = 5;
const BUFFER_PICK_WIDTH = 'w-48';
const NUMBER_CELL = `${FLOW_CYTOMETRY_CELL} text-right font-mono tabular-nums`;
const STEP_BAR = 'shadow-[inset_3px_0_0_0_var(--step)]';
const MIX_HEAD = 'bg-[color-mix(in_srgb,var(--step)_9%,transparent)]';
const STEP_LABEL =
  'mr-2 text-label-xs font-semibold uppercase tracking-wide text-[color:var(--step)]';

function Answer({ answer, isPull = false }: { answer: SheetAnswer; isPull?: boolean }) {
  if ('text' in answer) {
    return <span className={isPull ? 'font-semibold text-primary' : ''}>{answer.text}</span>;
  }
  return (
    <Tooltip content={answer.problem}>
      <span className="text-muted-foreground">—</span>
    </Tooltip>
  );
}

function looksOf(layout: PanelLayout): Map<string, MarkerLook> {
  return new Map(
    layout.lasers.flatMap(laser =>
      laser.slots.flatMap(slot =>
        slot.markers.flatMap(marker => {
          const color = marker.fluorColor ?? slot.color;
          const label = [marker.markerName, marker.fluor].filter(Boolean).join(' ');
          const secondaryLabel = marker.secondary?.material?.name.trim() ?? '';
          return [
            [marker.row.id, { label, color }] as const,
            ...(marker.secondary
              ? [[secondaryRowId(marker.row.id), { label: secondaryLabel, color }] as const]
              : []),
          ];
        })
      )
    )
  );
}

export function WorkbenchFlowCytometryMixes({
  panel,
  layout,
  samples,
  materials,
  pageId,
  actions,
}: WorkbenchFlowCytometryMixesProps) {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const { rowsWithoutStaining } = useMemo(() => panelMixes(panel), [panel]);
  const materialsById = useMemo(() => new Map(materials.map(item => [item.id, item])), [materials]);
  const bufferOptions = useMemo(
    (): SelectOption[] => materials.map(materialPickOption),
    [materials]
  );
  const looks = useMemo(() => looksOf(layout), [layout]);
  const sheet = useWorkbenchData(state =>
    mixSheet({
      protocol: state.protocol,
      panel,
      board: state.board,
      materials: materialsById,
      samples,
      looks,
    })
  );
  const settings = useWorkbenchData(state => ({
    volume: settingOf(
      state.protocol,
      state.board,
      findTerm(state.board.kinds, MIX_VOLUME_PER_WELL, [GENERAL]),
      { name: MIX_VOLUME_PER_WELL.word, unit: STAINING_VOLUME_UNIT }
    ),
    extra: settingOf(state.protocol, state.board, findTerm(state.board.kinds, EXTRA, [GENERAL]), {
      name: EXTRA.word,
      unit: EXTRA.unit ?? '',
    }),
  }));
  if (!sheet.length && !rowsWithoutStaining.length) return null;
  const mixCount = sheet.flatMap(entry => entry.mixes).filter(mix => mix.kind === 'mix').length;
  const writeTo = (setting: Setting) => (value: string) =>
    updateProtocol(draft => writeSetting(draft, setting.edit, value, undefined, pageId));
  const bufferName = (mix: MixSheetMix) =>
    [mix.bufferId && materialsById.get(mix.bufferId)?.name.trim()].find(Boolean) ?? 'Buffer';

  return (
    <section aria-label="Mixes" className="mt-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-2.5">
        <SubsectionHeader title="Mixes" meta={mixCount || undefined} />
        <span aria-hidden className={SECTION_RULE} />
      </div>
      {rowsWithoutStaining.length > 0 && (
        <p className="text-body-sm text-warning-text">
          No staining step yet:{' '}
          {rowsWithoutStaining
            .map(row =>
              [looks.get(row.id)?.label, materialsById.get(row.materialId)?.name.trim()].find(
                Boolean
              )
            )
            .filter(Boolean)
            .join(', ')}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <WorkbenchSetting label={MIX_VOLUME_PER_WELL.word} unit={settings.volume.unit}>
          <WorkbenchSettingControl
            label={MIX_VOLUME_PER_WELL.word}
            setting={settings.volume}
            onChange={writeTo(settings.volume)}
          />
        </WorkbenchSetting>
        <WorkbenchSetting label={EXTRA.word} unit={settings.extra.unit}>
          <WorkbenchSettingControl
            label={EXTRA.word}
            setting={settings.extra}
            onChange={writeTo(settings.extra)}
          />
        </WorkbenchSetting>
        <WorkbenchSetting label="Buffer">
          <WorkbenchMaterialSelector
            label="Buffer"
            newLabel="New material…"
            example="Stain buffer"
            options={bufferOptions}
            value={panel.buffer}
            isQuiet={false}
            className={BUFFER_PICK_WIDTH}
            clear={
              panel.buffer
                ? { label: 'No buffer', onClear: () => actions.setPanelBuffer(undefined) }
                : undefined
            }
            onPick={actions.setPanelBuffer}
            onCreate={actions.createPanelBuffer}
          />
        </WorkbenchSetting>
      </div>
      {sheet.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                <th className={FLOW_CYTOMETRY_HEAD_CELL}>Mix</th>
                <th className={FLOW_CYTOMETRY_HEAD_CELL}>Made up in</th>
                <th className={FLOW_CYTOMETRY_NUMBER_HEAD_CELL}>Wells</th>
                <th className={FLOW_CYTOMETRY_NUMBER_HEAD_CELL}>Per well</th>
                <th className={FLOW_CYTOMETRY_NUMBER_HEAD_CELL}>To pull</th>
              </tr>
            </thead>
            <tbody>
              {sheet.map(({ stain, mixes }) => (
                <Fragment key={stain.id}>
                  <tr>
                    <td
                      colSpan={COLUMN_COUNT}
                      className="border-b border-line-faint px-2.5 pb-1 pt-4 font-semibold"
                    >
                      {stain.name.trim() || 'Unnamed stain'}
                    </td>
                  </tr>
                  {mixes.map((mix, at) => {
                    const style = { '--step': stepColor(mix.step) } as CSSProperties;
                    const gap = at > 0 && (
                      <tr aria-hidden>
                        <td colSpan={COLUMN_COUNT} className="h-3 p-0" />
                      </tr>
                    );
                    if (mix.kind === 'shared') {
                      return (
                        <Fragment key={mix.key}>
                          {gap}
                          <tr style={style}>
                            <td
                              colSpan={COLUMN_COUNT}
                              className={`${FLOW_CYTOMETRY_CELL} ${STEP_BAR} text-muted-foreground`}
                            >
                              <span className={STEP_LABEL}>{mix.step}</span>
                              same mix as {mix.sharedWith}
                            </td>
                          </tr>
                        </Fragment>
                      );
                    }
                    return (
                      <Fragment key={mix.key}>
                        {gap}
                        <tr style={style} className={MIX_HEAD}>
                          <td className={`${FLOW_CYTOMETRY_CELL} ${STEP_BAR} font-semibold`}>
                            <span className={STEP_LABEL}>{mix.step}</span>
                            {mix.alsoFor.length > 0 && (
                              <span className="text-label-xs font-normal text-muted-foreground">
                                also for {mix.alsoFor.join(', ')}
                              </span>
                            )}
                          </td>
                          <td className={FLOW_CYTOMETRY_CELL}>
                            <WorkbenchMaterialSelector
                              label="Buffer"
                              newLabel="New material…"
                              example="Stain buffer"
                              options={bufferOptions}
                              value={mix.bufferId}
                              className={BUFFER_PICK_WIDTH}
                              onPick={materialId =>
                                actions.setMixBuffer(mix.stainIds, mix.step, materialId)
                              }
                              onCreate={(text, known) =>
                                actions.createMixBuffer(mix.stainIds, mix.step, text, known)
                              }
                            />
                          </td>
                          <td className={NUMBER_CELL}>{mix.wells}</td>
                          <td className={NUMBER_CELL}>
                            {mix.perWell || (
                              <Tooltip content={`Needs a ${MIX_VOLUME_PER_WELL.word}`}>
                                <span className="text-muted-foreground">—</span>
                              </Tooltip>
                            )}
                          </td>
                          <td className={NUMBER_CELL}>
                            {'text' in mix.make ? (
                              <span className="font-semibold text-primary">
                                Make {mix.make.text}
                              </span>
                            ) : (
                              <Answer answer={mix.make} />
                            )}
                          </td>
                        </tr>
                        {mix.items.map(item => (
                          <tr key={item.id} style={style}>
                            <td className={`${FLOW_CYTOMETRY_CELL} ${STEP_BAR}`}>
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  aria-hidden
                                  className={FLUOR_SQUARE}
                                  style={{ backgroundColor: item.color }}
                                />
                                {item.label}
                                {item.material && item.amount && (
                                  <span className="ml-1 text-muted-foreground">
                                    <WorkbenchFlowCytometryAmountField
                                      amount={item.amount}
                                      name={item.label}
                                      onChange={value =>
                                        item.material &&
                                        actions.writeMaterial(item.material.id, AMOUNT_FIELD, value)
                                      }
                                    />
                                  </span>
                                )}
                                {item.amountText && (
                                  <span className="ml-1 font-mono text-muted-foreground">
                                    {item.amountText}
                                  </span>
                                )}
                              </span>
                            </td>
                            <td className={FLOW_CYTOMETRY_CELL} />
                            <td className={FLOW_CYTOMETRY_CELL} />
                            <td className={NUMBER_CELL}>
                              <Answer answer={item.perWell} />
                            </td>
                            <td className={NUMBER_CELL}>
                              <Answer answer={item.toPull} isPull />
                            </td>
                          </tr>
                        ))}
                        <tr style={style}>
                          {mix.buffer.kind === 'over' ? (
                            <td
                              colSpan={COLUMN_COUNT}
                              className={`${FLOW_CYTOMETRY_CELL} ${STEP_BAR} text-warning-text`}
                            >
                              Over by {mix.buffer.by} per well: the fixed amounts don&apos;t fit in{' '}
                              {mix.perWell}
                            </td>
                          ) : (
                            <>
                              <td
                                className={`${FLOW_CYTOMETRY_CELL} ${STEP_BAR} text-muted-foreground`}
                              >
                                {bufferName(mix)} to add
                              </td>
                              <td className={FLOW_CYTOMETRY_CELL} />
                              <td className={FLOW_CYTOMETRY_CELL} />
                              <td className={NUMBER_CELL}>
                                <Answer answer={mix.buffer.perWell} />
                              </td>
                              <td className={NUMBER_CELL}>
                                <Answer answer={mix.buffer.toPull} isPull />
                              </td>
                            </>
                          )}
                        </tr>
                      </Fragment>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

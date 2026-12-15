import { useMemo, type CSSProperties, type ReactNode } from 'react';

import { normalizeMaterialKey, type LineValue } from '@odysseus/shared-schemas';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { renamePlateValue } from '../../../../utils/materials/renameFollowing';
import { recolorControl, renameControl } from '../../../../utils/plateMap/plateControls';
import { solidTint, type LineLayer } from '../../../../utils/plateMap/plateLayers';
import {
  plateLegend,
  type ControlLookalike,
  type LegendAmount,
  type LegendBlock,
  type LegendControl,
  type LegendName,
} from '../../../../utils/plateMap/plateLegend';
import { activeTabOf } from '../../../../utils/plateMap/plateMapTabs';
import { tinted } from '../../../../utils/plateMap/wellContents';
import { recolorValue } from '../../../../utils/plateMap/wellEdits';
import { SWATCH_HOVER } from '../../board/indicatorSwatch';
import { META_LABEL } from '../../board/metaLabelClass';
import { WorkbenchNameField } from '../../board/WorkbenchNameField';
import { PICK_NAME_ATTRIBUTE } from '../../tray/useTrayPickDrag';

import { usePlateMapBoard } from './usePlateMapBoard';
import { useRecoloring } from './useRecoloring';
import { useUpdatePlateMap } from './useUpdatePlateMap';
import { WorkbenchColorSwatchList } from './WorkbenchColorSwatchList';

import type { PlateMapCount } from '../../../../utils/plateMap/plateMapNames';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';

interface WorkbenchPlateLegendSectionProps {
  card: ShownPlateMap;
  layers: readonly LineLayer[];
  counts: readonly PlateMapCount[];
  onSelectWells: (keys: readonly string[]) => void;
}

const KEY_SHADES = [0, 0.5, 1].map(solidTint);
const SEPARATOR = 'text-muted-foreground/60';
const VALUE_NAME = 'text-body-sm text-foreground';
const CONTROLS_HEADING = 'Controls';
const SHADE_KEY = 'brighter → darker = higher → lower';
const BLOCK_GRID = 'grid grid-cols-[repeat(auto-fill,17rem)] gap-x-8 gap-y-3';
const NAME_ROOM = 'min-w-0 flex-1';
const TOP_LINE = 'flex items-baseline justify-between gap-3';
const WELL_COUNT = 'font-mono text-data-sm text-foreground';
const DETAIL_LINE = 'text-caption text-foreground/80';
const WELL_SWATCH =
  'relative mt-0.5 flex h-[15px] w-[22px] flex-none overflow-hidden border border-foreground/30 bg-background';
const SWATCH_PART = `h-full flex-1 ${SWATCH_HOVER}`;
const PLUS_LINE = 'flex flex-wrap gap-x-2 text-caption text-foreground';
const MINUS_LINE = 'flex flex-wrap gap-x-2 text-caption italic text-muted-foreground/80';
const LIST_ITEM = 'whitespace-nowrap';
const SHADE_SQUARE = 'h-2.5 w-2.5 flex-none';

const BAND_EDGE = '2px';
const STRIPE_HEIGHT = '3px';

function swatchLook({ kind, color }: LegendName): CSSProperties | undefined {
  if (!color) return undefined;
  if (kind === 'fill') return { backgroundColor: color };
  if (kind === 'band') return { boxShadow: `inset 0 0 0 ${BAND_EDGE} ${color}` };
  return {
    backgroundImage: `linear-gradient(${color}, ${color})`,
    backgroundSize: `100% ${STRIPE_HEIGHT}`,
    backgroundRepeat: 'no-repeat',
  };
}

function lookalikeText(
  { control, wellKeys, words, tabName }: ControlLookalike,
  isElsewhere: boolean
) {
  const isOne = wellKeys.length === 1;
  const where = isElsewhere ? ` on ${tabName}` : '';
  const found = isOne
    ? `1 ${words.noun}${where} holds`
    : `${wellKeys.length} ${words.plural}${where} hold`;
  return `${found} what ${control.name} ${words.plural} hold but ${isOne ? "isn't" : "aren't"} marked ${control.name}.`;
}

export function WorkbenchPlateLegendSection({
  card,
  layers,
  counts,
  onSelectWells,
}: WorkbenchPlateLegendSectionProps) {
  const updatePlateMap = useUpdatePlateMap(card.id);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const seriesById = useWorkbenchStore(state => state.protocol.series);
  const controls = useWorkbenchStore(state => state.protocol.controls);
  const board = usePlateMapBoard();
  const recoloring = useRecoloring();
  const legend = useMemo(
    () => plateLegend(card, seriesById, layers, controls, board),
    [card, seriesById, layers, controls, board]
  );
  const boardCountOf = new Map(
    counts
      .filter(count => count.kind === 'value')
      .map(count => [normalizeMaterialKey(count.subject), count.name])
  );
  const pickNameOf = (value: LineValue | undefined) =>
    value && boardCountOf.get(normalizeMaterialKey(value.text.trim()));
  const used = counts.filter(count => count.kind === 'used');
  const shownTabId = activeTabOf(card).id;
  const recoloredValue = card.lines
    .flatMap(line => line.values)
    .find(value => value.id === recoloring.recoloringId);
  const recoloredControl = controls.find(control => control.id === recoloring.recoloringId);
  const recolored = recoloredValue
    ? {
        current: recoloredValue.color,
        apply: (color: string) =>
          updatePlateMap(draft => recolorValue(draft, recoloredValue.id, color)),
      }
    : recoloredControl && {
        current: recoloredControl.color,
        apply: (color: string) =>
          updateProtocol(draft => recolorControl(draft, recoloredControl.id, color)),
      };

  const nameOfValue = (value: LineValue, shown: ReactNode) => (
    <WorkbenchNameField
      name={value.text}
      shown={shown}
      label={`Rename ${value.text}`}
      className={VALUE_NAME}
      onRename={next => updateProtocol(draft => renamePlateValue(draft, card.id, value.id, next))}
    />
  );

  const nameOf = (name: LegendName) => (
    <span key={name.key} {...{ [PICK_NAME_ATTRIBUTE]: pickNameOf(name.value) }}>
      {name.value ? (
        nameOfValue(name.value, name.text)
      ) : (
        <span className={VALUE_NAME}>{name.text}</span>
      )}
    </span>
  );

  const recolorButton = (
    id: string,
    label: string,
    look: CSSProperties | undefined,
    pickName?: string
  ) => (
    <button
      key={id}
      type="button"
      aria-label={`Change the color of ${label}`}
      className={SWATCH_PART}
      style={look}
      onClick={event => recoloring.toggle(id, event)}
      {...{ [PICK_NAME_ATTRIBUTE]: pickName }}
    />
  );

  const swatchOf = ({ names }: LegendBlock) => (
    <span className={WELL_SWATCH}>
      {names.map(name =>
        name.value ? (
          recolorButton(name.value.id, name.text, swatchLook(name), pickNameOf(name.value))
        ) : (
          <i key={name.key} className="h-full flex-1" />
        )
      )}
    </span>
  );

  const amountLineOf = (amount: LegendAmount, color: string | undefined) => (
    <span key={amount.text} className={`${TOP_LINE} ${DETAIL_LINE}`}>
      <span className="flex items-center gap-1.5">
        {color && (
          <i
            aria-hidden
            className={SHADE_SQUARE}
            style={{ backgroundColor: tinted(color, amount.shade) }}
          />
        )}
        {amount.text}
      </span>
      <b className={WELL_COUNT}>{amount.wellCount}</b>
    </span>
  );

  const blockOf = (block: LegendBlock) => (
    <div
      key={block.key}
      role="group"
      aria-label={block.names.map(name => name.text).join(' + ')}
      className="flex min-w-0 items-start gap-2"
    >
      {swatchOf(block)}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={TOP_LINE}>
          <span className={NAME_ROOM}>
            {block.names.flatMap((name, index) => [
              index > 0 && (
                <span key={`${name.key}:plus`} className={`mx-1 ${SEPARATOR}`}>
                  +
                </span>
              ),
              nameOf(name),
            ])}
          </span>
          {block.wellCount !== undefined && <b className={WELL_COUNT}>{block.wellCount}</b>}
        </div>
        {block.details.map(detail => (
          <span key={detail} className={DETAIL_LINE}>
            {detail}
          </span>
        ))}
        {block.amounts.map(amount => amountLineOf(amount, block.names[0].color))}
      </div>
    </div>
  );

  const controlBlockOf = ({ control, wellCount, added, lacking }: LegendControl) => (
    <div
      key={control.id}
      role="group"
      aria-label={control.name}
      className="flex min-w-0 items-start gap-2"
    >
      <span className={WELL_SWATCH}>
        {recolorButton(control.id, control.name, { backgroundColor: control.color })}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={TOP_LINE}>
          <span className={NAME_ROOM}>
            <WorkbenchNameField
              name={control.name}
              shown={<b>{control.name}</b>}
              label={`Rename ${control.name}`}
              className={VALUE_NAME}
              onRename={next => updateProtocol(draft => renameControl(draft, control.id, next))}
            />
          </span>
          <b className={WELL_COUNT}>{wellCount}</b>
        </div>
        {added.length > 0 && (
          <span className={PLUS_LINE}>
            {added.map((text, index) => (
              <span key={`${text}:${index}`} className={LIST_ITEM}>
                + {text}
              </span>
            ))}
          </span>
        )}
        {lacking.length > 0 && (
          <span className={MINUS_LINE}>
            {lacking.map((text, index) => (
              <span key={`${text}:${index}`} className={LIST_ITEM}>
                − {text}
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );

  if (!used.some(({ count }) => count)) return null;

  return (
    <div
      role="presentation"
      className="flex flex-col gap-3 border-t border-line-soft pt-2"
      onKeyDown={recoloring.closeOnEscape}
    >
      {legend.rows.length > 0 && (
        <div className="flex flex-col gap-4">
          {legend.rows.map(row => (
            <div key={row[0].key} className={BLOCK_GRID}>
              {row.map(blockOf)}
            </div>
          ))}
        </div>
      )}
      {legend.controls.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <div className="border-b border-line-soft pb-1">
            <span className={META_LABEL}>{CONTROLS_HEADING}</span>
          </div>
          <div className={BLOCK_GRID}>{legend.controls.map(controlBlockOf)}</div>
          {legend.lookalikes.map(lookalike => (
            <p key={lookalike.key} className="text-caption text-warning-text">
              {lookalikeText(lookalike, lookalike.tabId !== shownTabId)}{' '}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-warning-text-hover"
                onClick={() => onSelectWells(lookalike.wellKeys)}
              >
                Select {lookalike.wellKeys.length === 1 ? 'it' : 'them'}
              </button>
            </p>
          ))}
        </section>
      )}
      {recolored && (
        <WorkbenchColorSwatchList
          current={recolored.current}
          onPick={recoloring.closeOnPick(recolored.apply)}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-1 border-t border-line-soft pt-2 text-caption text-muted-foreground">
        {legend.fadesByAmount && (
          <span className="flex items-center gap-2">
            <span aria-hidden className="flex gap-0.5 text-foreground">
              {KEY_SHADES.map(strength => (
                <i
                  key={strength}
                  className={SHADE_SQUARE}
                  style={{ backgroundColor: tinted('currentColor', strength) }}
                />
              ))}
            </span>
            {SHADE_KEY}
          </span>
        )}
        <span className="flex flex-wrap items-center gap-x-2">
          {used.map(count => (
            <span key={count.key} {...{ [PICK_NAME_ATTRIBUTE]: count.name }}>
              {count.name} <span className={SEPARATOR}>·</span>{' '}
              <b className={WELL_COUNT}>{count.count}</b>
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

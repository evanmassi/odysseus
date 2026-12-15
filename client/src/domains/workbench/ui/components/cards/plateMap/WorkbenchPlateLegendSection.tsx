import { useMemo, type ReactNode } from 'react';

import { normalizeMaterialKey, type LineValue } from '@odysseus/shared-schemas';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { renamePlateValue } from '../../../../utils/materials/renameFollowing';
import { recolorControl, renameControl } from '../../../../utils/plateMap/plateControls';
import {
  plateLegend,
  type DoseKeyLine,
  type LegendPart,
  type LegendRow,
} from '../../../../utils/plateMap/plateLegend';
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

import type { LineLayer } from '../../../../utils/plateMap/plateLayers';
import type { PlateMapCount } from '../../../../utils/plateMap/plateMapNames';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';

interface WorkbenchPlateLegendSectionProps {
  card: ShownPlateMap;
  layers: readonly LineLayer[];
  counts: readonly PlateMapCount[];
}

const SHADE_STEPS = [100, 60, 30] as const;
const SEPARATOR = 'text-muted-foreground/60';
const VALUE_NAME = 'text-body-sm text-foreground';
const CONTROLS_HEADING = 'Controls';
const MOST_ROWS_PER_COLUMN = 4;
const WELL_SWATCH =
  'relative mt-0.5 flex h-[15px] w-[22px] flex-none overflow-hidden border border-foreground/30 bg-background';
const SWATCH_PART = `h-full flex-1 ${SWATCH_HOVER}`;
const PLUS_LINE = 'text-caption text-foreground';
const MINUS_LINE = 'text-caption italic text-muted-foreground/80';

const withAmount = (name: string, amount: string) => [name, amount].filter(Boolean).join(' · ');

function balancedColumns<Item>(items: readonly Item[]): Item[][] {
  const columns = Math.max(1, Math.ceil(items.length / MOST_ROWS_PER_COLUMN));
  const perColumn = Math.ceil(items.length / columns);
  return Array.from({ length: columns }, (_, index) =>
    items.slice(index * perColumn, (index + 1) * perColumn)
  );
}

const onlyText = (row: LegendRow) =>
  row.everyWellNames.length ? `${row.everyWellNames.join(' + ')} only` : 'Nothing added';

export function WorkbenchPlateLegendSection({
  card,
  layers,
  counts,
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

  const partName = (part: LegendPart) => {
    const shown = withAmount(part.text, part.amount);
    return (
      <span key={part.key} {...{ [PICK_NAME_ATTRIBUTE]: pickNameOf(part.value) }}>
        {part.value ? nameOfValue(part.value, shown) : <span className={VALUE_NAME}>{shown}</span>}
      </span>
    );
  };

  const recolorButton = (
    id: string,
    label: string,
    color: string | undefined,
    pickName?: string
  ) => (
    <button
      key={id}
      type="button"
      aria-label={`Change the color of ${label}`}
      className={SWATCH_PART}
      style={{ backgroundColor: color }}
      onClick={event => recoloring.toggle(id, event)}
      {...{ [PICK_NAME_ATTRIBUTE]: pickName }}
    />
  );

  const swatchOf = (row: LegendRow) => {
    const fills = row.parts.filter(part => part.role === 'fill');
    const stripes = row.parts.filter(part => part.role === 'stripe');
    const band = row.parts.find(part => part.role === 'band');
    const [onlyMark] = [band, ...stripes].filter(part => part?.value);
    const shadedColor = (part: LegendPart) => part.color && tinted(part.color, part.shade);
    const partButton = (part: LegendPart, color: string | undefined) =>
      part.value &&
      recolorButton(
        part.value.id,
        withAmount(part.text, part.amount),
        color,
        pickNameOf(part.value)
      );
    return (
      <span className={WELL_SWATCH} style={band ? { borderColor: shadedColor(band) } : undefined}>
        {row.control
          ? recolorButton(row.control.id, row.control.name, row.control.color)
          : fills.length
            ? fills.map(
                part =>
                  partButton(part, shadedColor(part)) ?? (
                    <i key={part.key} className="h-full flex-1" />
                  )
              )
            : onlyMark && partButton(onlyMark, undefined)}
        {stripes.length > 0 && (
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex flex-col">
            {stripes.map(part => (
              <i
                key={part.key}
                className="h-[3px]"
                style={{ backgroundColor: shadedColor(part) }}
              />
            ))}
          </span>
        )}
      </span>
    );
  };

  const rowName = (row: LegendRow) => {
    if (row.control) {
      const { control } = row;
      return (
        <WorkbenchNameField
          name={control.name}
          shown={<b>{control.name}</b>}
          label={`Rename ${control.name}`}
          className={VALUE_NAME}
          onRename={next => updateProtocol(draft => renameControl(draft, control.id, next))}
        />
      );
    }
    if (!row.parts.length) return <span className={VALUE_NAME}>{onlyText(row)}</span>;
    return (
      <span className="inline-flex flex-wrap items-baseline gap-x-1">
        {row.parts.flatMap((part, index) => [
          index > 0 && (
            <span key={`${part.key}:plus`} className={SEPARATOR}>
              +
            </span>
          ),
          partName(part),
        ])}
      </span>
    );
  };

  const rowCells = (row: LegendRow) => [
    <span key={`${row.key}:name`} className="flex items-start gap-1.5">
      {swatchOf(row)}
      <span className="flex flex-col">
        {rowName(row)}
        {row.control && (
          <span className={PLUS_LINE}>
            {row.parts.length
              ? row.parts.map(part => `+ ${withAmount(part.text, part.amount)}`).join('   ')
              : onlyText(row)}
          </span>
        )}
        {row.missing.length > 0 && (
          <span className={MINUS_LINE}>
            {row.missing.map(part => `− ${part.text}`).join('   ')}
          </span>
        )}
      </span>
    </span>,
    <b key={`${row.key}:count`} className="text-right font-mono text-data-sm text-foreground">
      {row.wellKeys.length}
    </b>,
  ];

  const rowColumns = (rows: readonly LegendRow[]) => (
    <div className="flex flex-wrap gap-x-7 gap-y-2">
      {balancedColumns(rows).map(column => (
        <div
          key={column[0].key}
          className="grid grid-cols-[max-content_max-content] items-start gap-x-4 gap-y-1.5 text-body-sm text-foreground"
        >
          {column.flatMap(rowCells)}
        </div>
      ))}
    </div>
  );

  const doseLine = (dose: DoseKeyLine) => (
    <div key={dose.key} className="flex items-start gap-2 text-caption text-muted-foreground">
      <span aria-hidden className="flex flex-col gap-0.5 pt-0.5">
        {dose.owners.map((owner, index) => (
          <span key={`${owner.text}:${index}`} className="flex gap-0.5">
            {SHADE_STEPS.map(strength => (
              <i
                key={strength}
                className="h-2.5 w-2.5"
                style={{ backgroundColor: tinted(owner.color ?? 'currentColor', strength) }}
              />
            ))}
          </span>
        ))}
      </span>
      <span>
        <span className="text-foreground">{dose.owners.map(owner => owner.text).join(' + ')}:</span>{' '}
        {dose.range} <span className={SEPARATOR}>·</span> stronger color = higher {dose.word}
      </span>
    </div>
  );

  if (!used.some(({ count }) => count)) return null;

  return (
    <div
      role="presentation"
      className="flex flex-col gap-3 border-t border-line-soft pt-2"
      onKeyDown={recoloring.closeOnEscape}
    >
      <div className="flex flex-wrap items-start gap-x-10 gap-y-3">
        {legend.rows.length > 0 && <section>{rowColumns(legend.rows)}</section>}
        {legend.controls.length > 0 && (
          <section className="flex flex-col">
            <div className="mb-1 border-b border-line-soft pb-1">
              <span className={META_LABEL}>{CONTROLS_HEADING}</span>
            </div>
            {rowColumns(legend.controls)}
          </section>
        )}
      </div>
      {legend.doses.length > 0 && (
        <div className="flex flex-col gap-1">{legend.doses.map(doseLine)}</div>
      )}
      {recolored && (
        <WorkbenchColorSwatchList
          current={recolored.current}
          onPick={color => {
            recolored.apply(color);
            recoloring.close();
          }}
        />
      )}
      <div className="flex flex-wrap items-center gap-x-2 text-caption text-muted-foreground">
        {used.map(count => (
          <span key={count.key} {...{ [PICK_NAME_ATTRIBUTE]: count.name }}>
            {count.name} <span className={SEPARATOR}>·</span>{' '}
            <b className="font-mono text-data-sm text-foreground">{count.count}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

import type { ReactNode } from 'react';

import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { renamePlateValue } from '../../../../utils/materials/renameFollowing';
import { plainAmountProgress, plainAmountsOf } from '../../../../utils/plateMap/plainAmounts';
import { recolorControl, renameControl } from '../../../../utils/plateMap/plateControls';
import { solidTint } from '../../../../utils/plateMap/plateLayers';
import {
  lineValueCounts,
  seriesLegendWord,
  type PlateMapCount,
} from '../../../../utils/plateMap/plateMapNames';
import { tinted } from '../../../../utils/plateMap/wellContents';
import { recolorValue, renameLine } from '../../../../utils/plateMap/wellEdits';
import {
  indicatorSwatchClass,
  indicatorSwatchStyle,
  SWATCH_HOVER,
} from '../../board/indicatorSwatch';
import { META_LABEL } from '../../board/metaLabelClass';
import { WorkbenchNameField } from '../../board/WorkbenchNameField';
import { PICK_NAME_ATTRIBUTE } from '../../tray/useTrayPickDrag';

import { usePlateMapBoard } from './usePlateMapBoard';
import { useRecoloring } from './useRecoloring';
import { useUpdatePlateMap } from './useUpdatePlateMap';
import { WorkbenchColorSwatchList } from './WorkbenchColorSwatchList';

import type { IndicatorKind, PlateIndicator } from '../../../../utils/plateMap/plateLayers';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type { PlateLine } from '@odysseus/shared-schemas';

interface WorkbenchPlateLegendSectionProps {
  card: ShownPlateMap;
  colorLines: readonly PlateLine[];
  counts: readonly PlateMapCount[];
  indicators: readonly PlateIndicator[];
}

const SHADE_STEPS = [100, 60, 30] as const;
const SEPARATOR = 'text-muted-foreground/60';
const VALUE_NAME = 'text-body-sm text-foreground';
const TREATMENTS_HEADING = 'Treatments';
const CONDITIONS_HEADING = 'Conditions';
const CONTROLS_HEADING = 'Controls';
const MOST_ROWS_PER_COLUMN = 4;

interface Treatment {
  value: PlateLine['values'][number];
  amounts: Array<{ text: string; keys: readonly string[]; shade: number }>;
}

interface LegendSection {
  label: string;
  lines: PlateLine[];
  treatments: Treatment[];
  indicators: PlateIndicator[];
}

interface LegendEntry {
  key: string;
  swatch: IndicatorKind;
  color: string | undefined;
  recolorId: string | undefined;
  label: string;
  name: ReactNode;
  count: number | undefined;
  pickName: string | undefined;
}

const withAmount = (name: string, amount: string) => [name, amount].filter(Boolean).join(' · ');

function balancedColumns<Item>(items: readonly Item[]): Item[][] {
  const columns = Math.max(1, Math.ceil(items.length / MOST_ROWS_PER_COLUMN));
  const perColumn = Math.ceil(items.length / columns);
  return Array.from({ length: columns }, (_, index) =>
    items.slice(index * perColumn, (index + 1) * perColumn)
  );
}

export function WorkbenchPlateLegendSection({
  card,
  colorLines,
  counts,
  indicators,
}: WorkbenchPlateLegendSectionProps) {
  const updatePlateMap = useUpdatePlateMap(card.id);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const seriesById = useWorkbenchStore(state => state.protocol.series);
  const controls = useWorkbenchStore(state => state.protocol.controls);
  const board = usePlateMapBoard();
  const recoloring = useRecoloring();
  const wellsOnLine = lineValueCounts(card);
  const boardCountOf = new Map(
    counts
      .filter(count => count.kind === 'value')
      .map(count => [normalizeMaterialKey(count.subject), count])
  );
  const valueTexts = new Map(
    card.lines.flatMap(line => line.values.map(value => [value.id, value.text] as const))
  );
  const treatmentsOf = (line: PlateLine): Treatment[] =>
    line.values
      .filter(value => value.text.trim() && wellsOnLine.get(value.id))
      .map(value => ({
        value,
        amounts: plainAmountsOf(card, line.id, value.id).map(({ text, keys }) => ({
          text,
          keys,
          shade: solidTint(plainAmountProgress(card, keys[0], line)),
        })),
      }));
  const treatments = colorLines.flatMap(treatmentsOf);
  const used = counts.filter(count => count.kind === 'used');
  const legendWords = new Set(
    Object.values(card.samples).flatMap(lines =>
      colorLines.flatMap(line => {
        const series = seriesById[lines[line.id]?.seriesId ?? ''];
        return series ? [seriesLegendWord(series, board)] : [];
      })
    )
  );
  const shadeGroups = [
    ...treatments.map(({ value, amounts }) => ({
      color: value.color,
      shades: amounts.map(({ shade }) => shade),
    })),
    ...card.lines.map(line => {
      const onLine = indicators.filter(indicator => indicator.lineId === line.id);
      return { color: onLine[0]?.color, shades: onLine.map(({ shade }) => shade) };
    }),
  ];
  const shadedGroup = shadeGroups.find(({ shades }) => new Set(shades).size > 1);
  if (shadedGroup) legendWords.add('amount');
  const shadeKeyColor = treatments[0]?.value.color ?? shadedGroup?.color ?? 'currentColor';
  const isShaded = legendWords.size > 0;
  const legendWord = legendWords.size === 1 ? [...legendWords][0] : 'amount';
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

  const sections = new Map<string, LegendSection>();
  const addToSection = (line: PlateLine, fallback: string, content: Partial<LegendSection>) => {
    const label = line.name.trim() || fallback;
    const key = normalizeMaterialKey(label);
    const section = sections.get(key) ?? { label, lines: [], treatments: [], indicators: [] };
    section.lines.push(line);
    section.treatments.push(...(content.treatments ?? []));
    section.indicators.push(...(content.indicators ?? []));
    sections.set(key, section);
  };
  for (const line of colorLines) {
    const onLine = treatmentsOf(line);
    if (onLine.length) addToSection(line, TREATMENTS_HEADING, { treatments: onLine });
  }
  for (const line of card.lines) {
    const onLine = indicators.filter(
      indicator => indicator.lineId === line.id && indicator.kind !== 'fill'
    );
    if (onLine.length) addToSection(line, CONDITIONS_HEADING, { indicators: onLine });
  }

  const valueName = (valueId: string, text: string, shown = text) => (
    <WorkbenchNameField
      name={text}
      shown={shown}
      label={`Rename ${text}`}
      className={VALUE_NAME}
      onRename={next => updateProtocol(draft => renamePlateValue(draft, card.id, valueId, next))}
    />
  );

  const entriesOf = (section: LegendSection): LegendEntry[] => [
    ...section.treatments.flatMap(({ value, amounts }): LegendEntry[] => {
      const entry: LegendEntry = {
        key: value.id,
        swatch: 'fill',
        color: value.color,
        recolorId: value.id,
        label: value.text,
        name: valueName(value.id, value.text),
        count: wellsOnLine.get(value.id),
        pickName: boardCountOf.get(normalizeMaterialKey(value.text.trim()))?.name,
      };
      if (amounts.length < 2) return [entry];
      const others = (entry.count ?? 0) - amounts.reduce((sum, { keys }) => sum + keys.length, 0);
      return [
        ...amounts.map(
          ({ text, keys, shade }): LegendEntry => ({
            ...entry,
            key: `${value.id}:${text}`,
            color: value.color && tinted(value.color, shade),
            label: withAmount(value.text, text),
            name: valueName(value.id, value.text, withAmount(value.text, text)),
            count: keys.length,
            pickName: undefined,
          })
        ),
        ...(others > 0 ? [{ ...entry, count: others, pickName: undefined }] : []),
      ];
    }),
    ...section.indicators.map((indicator, index): LegendEntry => {
      const isRepeated = section.indicators.some(
        other => other !== indicator && other.label === indicator.label
      );
      const shown =
        isRepeated && indicator.amount
          ? withAmount(indicator.label, indicator.amount)
          : indicator.label;
      return {
        key: `${indicator.lineId}:${indicator.valueId}:${index}`,
        swatch: indicator.kind === 'stripe' ? 'stripe' : 'band',
        color: tinted(indicator.color, indicator.shade),
        recolorId: indicator.valueId,
        label: shown || indicator.text,
        name: indicator.valueId
          ? valueName(
              indicator.valueId,
              valueTexts.get(indicator.valueId) ?? indicator.label,
              shown
            )
          : shown,
        count: indicator.wellsInMap,
        pickName: undefined,
      };
    }),
  ];

  const controlEntries = controls.flatMap((control): LegendEntry[] => {
    const count = Object.values(card.control).filter(id => id === control.id).length;
    if (!count) return [];
    return [
      {
        key: control.id,
        swatch: 'fill',
        color: control.color,
        recolorId: control.id,
        label: control.name,
        name: (
          <WorkbenchNameField
            name={control.name}
            shown={<b>{control.name}</b>}
            label={`Rename ${control.name}`}
            className={VALUE_NAME}
            onRename={next => updateProtocol(draft => renameControl(draft, control.id, next))}
          />
        ),
        count,
        pickName: undefined,
      },
    ];
  });

  const sectionHeading = (section: LegendSection) => (
    <div className="mb-1 border-b border-line-soft pb-1">
      <WorkbenchNameField
        name={section.label}
        shown={section.label}
        label="Line name"
        className={META_LABEL}
        onRename={name =>
          updatePlateMap(draft => section.lines.forEach(line => renameLine(draft, line.id, name)))
        }
      />
    </div>
  );

  const entryCells = (entry: LegendEntry) => [
    <span
      key={`${entry.key}:name`}
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
      {...{ [PICK_NAME_ATTRIBUTE]: entry.pickName }}
    >
      <button
        type="button"
        aria-label={`Change the color of ${entry.label}`}
        disabled={!entry.recolorId}
        className={`${indicatorSwatchClass(entry.swatch)} ${SWATCH_HOVER}`}
        style={indicatorSwatchStyle(entry.swatch, entry.color)}
        onClick={event => entry.recolorId && recoloring.toggle(entry.recolorId, event)}
      />
      {entry.name}
    </span>,
    <b key={`${entry.key}:count`} className="text-right font-mono text-data-sm text-foreground">
      {entry.count}
    </b>,
  ];

  const entryColumns = (entries: readonly LegendEntry[]) => (
    <div className="flex gap-x-7">
      {balancedColumns(entries).map(column => (
        <div
          key={column[0].key}
          className="grid grid-cols-[max-content_max-content] items-center gap-x-4 gap-y-1 text-body-sm text-foreground"
        >
          {column.flatMap(entryCells)}
        </div>
      ))}
    </div>
  );

  if (!used.some(({ count }) => count)) return null;

  return (
    <div
      role="presentation"
      className="flex flex-col gap-2 border-t border-line-soft pt-2"
      onKeyDown={recoloring.closeOnEscape}
    >
      <div className="flex flex-wrap items-start gap-x-10 gap-y-3">
        {[...sections.values()].map(section => {
          return (
            <section key={section.lines.map(line => line.id).join('|')} className="flex flex-col">
              {sectionHeading(section)}
              {entryColumns(entriesOf(section))}
            </section>
          );
        })}
        {controlEntries.length > 0 && (
          <section className="flex flex-col">
            <div className="mb-1 border-b border-line-soft pb-1">
              <span className={META_LABEL}>{CONTROLS_HEADING}</span>
            </div>
            {entryColumns(controlEntries)}
          </section>
        )}
      </div>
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
        {used.length > 0 && isShaded && <span className={SEPARATOR}>·</span>}
        {isShaded && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex gap-0.5">
              {SHADE_STEPS.map(strength => (
                <i
                  key={strength}
                  className="h-2.5 w-2.5"
                  style={{
                    backgroundColor: tinted(shadeKeyColor, strength),
                  }}
                />
              ))}
            </span>
            stronger color = higher {legendWord}
          </span>
        )}
      </div>
    </div>
  );
}

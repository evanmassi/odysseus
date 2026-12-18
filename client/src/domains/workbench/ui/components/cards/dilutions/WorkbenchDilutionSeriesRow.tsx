import { useState } from 'react';

import { RotateCcw } from 'lucide-react';

import { Tooltip } from '@shared/ui';

import { focusOnMount } from '../../../../utils/dom/focusOnMount';
import { DILUTION_FACTOR, POINTS, REPLICATES } from '../../../../utils/terms/termList';
import { lowerLead } from '../../../../utils/values/valueNames';
import { unitChoices } from '../../../../utils/values/valueUnits';
import { CARD_ICONS } from '../../board/cardIcons';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';
import { WorkbenchIndicatorSwatch } from '../../board/WorkbenchIndicatorSwatch';
import { WorkbenchSetting, WorkbenchSettingInput } from '../../board/WorkbenchSetting';

import type {
  CountField,
  SeriesCountView,
  SeriesField,
  SeriesRowView,
} from '../../../../utils/dilutions/seriesNumbers';
import type { PlateSwatch } from '../../../../utils/plateMap/plateSwatches';

export interface SeriesRowTop {
  key: string;
  subject: string;
  swatch: PlateSwatch | undefined;
  view: SeriesRowView;
  units: readonly string[] | undefined;
}

interface WorkbenchDilutionSeriesRowProps {
  view: SeriesRowView;
  tops: readonly SeriesRowTop[];
  places: readonly string[];
  assaySetupTitle: string;
  onChange: (field: Exclude<SeriesField, 'top'>, value: string) => void;
  onTopChange: (key: string, value: string) => void;
  onTopUnitChange: (key: string, unit: string) => void;
}

interface CountSettingProps {
  label: string;
  unit?: string;
  count: SeriesCountView;
  places: readonly string[];
  assaySetupTitle: string;
  onChange: (value: string) => void;
}

const PlateCountIcon = CARD_ICONS.plateMap;

function CountSetting({
  label,
  unit,
  count,
  places,
  assaySetupTitle,
  onChange,
}: CountSettingProps) {
  const [typed, setTyped] = useState<string>();
  const { value, inherited, counted, isUnreadable } = count;
  const where = places.join(', ') || 'the plate';
  const shownWhenClear = inherited || (counted === undefined ? '' : String(counted));
  const isTypedOver = !!value.trim();

  if (counted !== undefined && !inherited && typed === undefined && !isTypedOver) {
    return (
      <WorkbenchSetting label={label} unit={unit}>
        <Tooltip content={`Counted from ${where} · click to type over it`}>
          <button
            type="button"
            className="inline-edit flex h-7 items-center gap-1.5 font-mono text-data text-info-text"
            onClick={() => setTyped(String(counted))}
          >
            <PlateCountIcon aria-hidden className="h-3.5 w-3.5" />
            {counted}
          </button>
        </Tooltip>
      </WorkbenchSetting>
    );
  }

  return (
    <WorkbenchSetting label={label} unit={unit}>
      <WorkbenchSettingInput
        label={label}
        value={typed ?? value}
        placeholder={shownWhenClear || 'needed'}
        isInvalid={isUnreadable}
        inputRef={typed === undefined ? undefined : focusOnMount}
        onChange={next => {
          setTyped(next);
          onChange(next);
        }}
        onFocus={() => setTyped(typed ?? value)}
        onBlur={() => setTyped(undefined)}
      />
      {shownWhenClear && isTypedOver && (
        <Tooltip
          content={`Typed in · ${inherited ? `${assaySetupTitle} says` : `${where} counts`} ${shownWhenClear} · use that`}
        >
          <button
            type="button"
            aria-label={`Use the ${label.toLowerCase()} ${inherited ? `set in ${assaySetupTitle}` : `counted from ${where}`}`}
            className="text-info-text hover:text-foreground"
            onClick={() => onChange('')}
          >
            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
      )}
    </WorkbenchSetting>
  );
}

export function WorkbenchDilutionSeriesRow({
  view,
  tops,
  places,
  assaySetupTitle,
  onChange,
  onTopChange,
  onTopUnitChange,
}: WorkbenchDilutionSeriesRowProps) {
  const countSetting = (field: CountField, label: string, unit?: string) => (
    <CountSetting
      label={label}
      unit={unit}
      count={view.counts[field]}
      places={places}
      assaySetupTitle={assaySetupTitle}
      onChange={value => onChange(field, value)}
    />
  );
  return (
    <div className="flex flex-wrap gap-x-7 gap-y-2">
      <WorkbenchSetting label={view.topWord}>
        {tops.map(top => (
          <span key={top.key} className="flex items-center gap-1.5">
            {top.swatch && <WorkbenchIndicatorSwatch swatch={top.swatch} />}
            <WorkbenchAmountField
              size="xs"
              value={top.view.top}
              unit={top.view.unit}
              unitOptions={top.units && unitChoices(top.units)}
              placeholder={top.view.inheritedTop || '0'}
              label={
                top.swatch ? `${top.subject} ${lowerLead(top.view.topWord)}` : top.view.topWord
              }
              isInvalid={top.view.isTopUnreadable}
              onValueChange={value => onTopChange(top.key, value)}
              onUnitChange={unit => onTopUnitChange(top.key, unit)}
            />
          </span>
        ))}
      </WorkbenchSetting>
      <WorkbenchSetting label={DILUTION_FACTOR.word}>
        1:
        <WorkbenchSettingInput
          label={DILUTION_FACTOR.word}
          value={view.dilutionFactor}
          placeholder={view.inheritedDilutionFactor}
          onChange={value => onChange('dilutionFactor', value)}
        />
      </WorkbenchSetting>
      {countSetting('points', POINTS.word)}
      {countSetting('replicates', REPLICATES.word, 'per point')}
    </div>
  );
}

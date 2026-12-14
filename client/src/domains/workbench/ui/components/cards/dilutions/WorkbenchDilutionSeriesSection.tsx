import type { ReactNode } from 'react';

import { Button, Tooltip } from '@shared/ui';

import { SHARED_PREP_VALUES } from '../../../../utils/dilutions/dilutionCalculations';
import { ROUND_TO, WORKING_STRENGTH } from '../../../../utils/terms/termList';
import { META_LABEL } from '../../board/metaLabelClass';
import { WorkbenchIndicatorSwatch } from '../../board/WorkbenchIndicatorSwatch';
import {
  WorkbenchSetting,
  WorkbenchSettingControl,
  WorkbenchSettingInput,
  WorkbenchSettingLabel,
} from '../../board/WorkbenchSetting';

import { WorkbenchDilutionSeriesRow } from './WorkbenchDilutionSeriesRow';
import { WorkbenchDilutionStockField } from './WorkbenchDilutionStockField';
import { WorkbenchDilutionStripPreview } from './WorkbenchDilutionStripPreview';

import type {
  DilutionPrep,
  SeriesPrepKey,
  SharedPrepField,
} from '../../../../utils/dilutions/dilutionPrep';
import type { SeriesField, SeriesRowView } from '../../../../utils/dilutions/seriesNumbers';
import type { PlateSwatch } from '../../../../utils/plateMap/plateSwatches';

interface WorkbenchDilutionSeriesSectionProps {
  id: string;
  subject: string;
  places: readonly string[];
  color: string | undefined;
  swatch: PlateSwatch;
  prep: DilutionPrep;
  diluentField: ReactNode;
  onSharedChange: (field: SharedPrepField, value: string) => void;
  onRoundToChange: (value: string) => void;
  onStockSave: (value: string, unit: string) => void;
  seriesRow: SeriesRowView;
  topUnits: readonly string[] | undefined;
  plateNames: readonly string[];
  assaySetupTitle: string;
  isPainted: boolean;
  onSeriesChange: (field: SeriesField, value: string) => void;
  onTopUnitChange: (unit: string) => void;
  onRemove: () => void;
  onPutOnPlate: (() => void) | undefined;
}

const NO_EXTRA = 'none';

export const PLAIN_RAIL = 'hsl(var(--muted-foreground))';

export function WorkbenchDilutionSeriesSection({
  id,
  subject,
  places,
  color,
  swatch,
  prep,
  diluentField,
  onSharedChange,
  onRoundToChange,
  onStockSave,
  seriesRow,
  topUnits,
  plateNames,
  assaySetupTitle,
  isPainted,
  onSeriesChange,
  onTopUnitChange,
  onRemove,
  onPutOnPlate,
}: WorkbenchDilutionSeriesSectionProps) {
  const rail = color ?? PLAIN_RAIL;

  const sharedField = (key: SeriesPrepKey) => {
    const field = prep.shared[key];
    const label = SHARED_PREP_VALUES[key].term.word;
    return (
      <WorkbenchSetting key={key} label={label} unit={field.unit}>
        <WorkbenchSettingControl
          label={label}
          setting={field}
          placeholder={field.inherited || (key === 'extra' ? NO_EXTRA : undefined)}
          onChange={value => onSharedChange(field, value)}
        />
      </WorkbenchSetting>
    );
  };

  return (
    <section
      data-focus-item
      className="group/series flex flex-col gap-2 border-l-[3px] pb-1 pl-3"
      style={{ borderLeftColor: rail }}
    >
      <div
        className="-ml-3 flex items-baseline gap-3 py-1 pl-3"
        style={{
          backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${rail} 15%, transparent), transparent 70%)`,
        }}
      >
        <span className="flex self-center">
          <WorkbenchIndicatorSwatch swatch={swatch} />
        </span>
        <span className="text-label-lg font-semibold text-foreground">
          {subject || 'Unnamed treatment'}
        </span>
        <span className="font-mono text-data-sm text-muted-foreground">{prep.summary}</span>
        {places.length > 0 && (
          <span className="text-body-sm text-muted-foreground">for {places.join(', ')}</span>
        )}
        {!isPainted && <span className="text-body-sm text-muted-foreground">not on a plate</span>}
        {!isPainted && onPutOnPlate && (
          <Tooltip content="Then select wells, open Dilution and use this one">
            <Button
              variant="ghost-primary"
              size="xs"
              className="self-center"
              onClick={onPutOnPlate}
            >
              Put on a plate…
            </Button>
          </Tooltip>
        )}
        <Button
          variant="ghost-danger"
          size="xs"
          className="ml-auto self-center opacity-0 focus-visible:opacity-100 group-hover/series:opacity-100"
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>
      <WorkbenchDilutionSeriesRow
        view={seriesRow}
        topUnits={topUnits}
        places={plateNames}
        assaySetupTitle={assaySetupTitle}
        onChange={onSeriesChange}
        onTopUnitChange={onTopUnitChange}
      />
      <div className="flex flex-wrap gap-x-7 gap-y-2">
        {sharedField('volumePerWell')}
        {!prep.isCellsPerWell && (
          <div className="flex flex-col gap-1">
            <WorkbenchSettingLabel label={WORKING_STRENGTH.word} />
            <b className="flex h-7 items-center font-mono text-data text-primary">
              {prep.kind === 'ready' ? prep.strength : '—'}
            </b>
          </div>
        )}
        {sharedField('extra')}
        <WorkbenchSetting label={ROUND_TO.word} unit="µL">
          <WorkbenchSettingInput
            label={ROUND_TO.word}
            value={prep.roundTo.own}
            placeholder={prep.roundTo.inherited}
            onChange={onRoundToChange}
          />
        </WorkbenchSetting>
        {diluentField}
      </div>
      {prep.kind === 'problem' ? (
        <p className="text-body-sm text-muted-foreground">{prep.problem}</p>
      ) : (
        <>
          {prep.stock.kind === 'ask' && (
            <WorkbenchDilutionStockField
              key={prep.stock.need}
              ask={prep.stock}
              onSave={onStockSave}
            />
          )}
          {prep.stock.kind === 'problem' && (
            <p className="text-body-sm text-warning-text">{prep.stock.issue}</p>
          )}
          <WorkbenchDilutionStripPreview prep={prep} svgId={`dilution-strip-${id}`} color={color} />
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-body-sm text-foreground">
            {prep.notes.map(([label, value]) => (
              <span key={label}>
                <span className={`${META_LABEL} mr-1`}>{label}</span> {value}
              </span>
            ))}
          </div>
          {prep.warnings.map(warning => (
            <p key={warning.text} className="text-body-sm text-warning-text">
              {warning.text}
            </p>
          ))}
        </>
      )}
    </section>
  );
}

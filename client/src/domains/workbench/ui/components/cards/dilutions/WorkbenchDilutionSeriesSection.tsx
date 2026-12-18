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

import { WorkbenchDilutionStockField } from './WorkbenchDilutionStockField';
import { WorkbenchDilutionStripPreview } from './WorkbenchDilutionStripPreview';

import type {
  DilutionPrep,
  SeriesPrepKey,
  SharedPrepField,
} from '../../../../utils/dilutions/dilutionPrep';
import type { PlateSwatch } from '../../../../utils/plateMap/plateSwatches';

interface SectionPartner {
  key: string;
  subject: string;
}

interface WorkbenchDilutionSeriesSectionProps {
  id: string;
  subject: string;
  places: readonly string[];
  color: string | undefined;
  swatches: readonly PlateSwatch[];
  prep: DilutionPrep;
  diluentField: ReactNode;
  onSharedChange: (field: SharedPrepField, value: string) => void;
  onRoundToChange: ((value: string) => void) | undefined;
  onStockSave: (drugKey: string, value: string, unit: string) => void;
  numbers: ReactNode;
  isPainted: boolean;
  partners: readonly SectionPartner[];
  issue: string | undefined;
  onDiluteTogether: (partnerKey: string) => void;
  onDiluteSeparately: (() => void) | undefined;
  onRemove: (() => void) | undefined;
  onPutOnPlate: (() => void) | undefined;
}

const NO_EXTRA = 'none';

export const PLAIN_RAIL = 'hsl(var(--muted-foreground))';

export function WorkbenchDilutionSeriesSection({
  id,
  subject,
  places,
  color,
  swatches,
  prep,
  diluentField,
  onSharedChange,
  onRoundToChange,
  onStockSave,
  numbers,
  isPainted,
  partners,
  issue,
  onDiluteTogether,
  onDiluteSeparately,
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
        <span className="flex gap-1 self-center">
          {swatches.map((swatch, at) => (
            <WorkbenchIndicatorSwatch key={at} swatch={swatch} />
          ))}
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
        <span className="ml-auto flex items-center gap-2 self-center">
          {onDiluteSeparately && !issue && (
            <Button variant="ghost" size="xs" onClick={onDiluteSeparately}>
              Dilute separately
            </Button>
          )}
          {onRemove && (
            <Button
              variant="ghost-danger"
              size="xs"
              className="opacity-0 focus-visible:opacity-100 group-hover/series:opacity-100"
              onClick={onRemove}
            >
              Remove
            </Button>
          )}
        </span>
      </div>
      {issue && (
        <p className="flex flex-wrap items-center gap-x-3 text-body-sm text-warning-text">
          {issue}
          {onDiluteSeparately && (
            <Button variant="ghost" size="xs" onClick={onDiluteSeparately}>
              Dilute separately
            </Button>
          )}
        </p>
      )}
      {partners.map(partner => (
        <p
          key={partner.key}
          className="flex flex-wrap items-center gap-x-3 text-body-sm text-muted-foreground"
        >
          {`${partner.subject || 'Unnamed treatment'} is in the same wells`}
          <Button variant="ghost-primary" size="xs" onClick={() => onDiluteTogether(partner.key)}>
            Dilute together
          </Button>
        </p>
      ))}
      {numbers}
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
        {onRoundToChange && (
          <WorkbenchSetting label={ROUND_TO.word} unit="µL">
            <WorkbenchSettingInput
              label={ROUND_TO.word}
              value={prep.roundTo.own}
              placeholder={prep.roundTo.inherited}
              onChange={onRoundToChange}
            />
          </WorkbenchSetting>
        )}
        {diluentField}
      </div>
      {prep.kind === 'problem' ? (
        <p className="text-body-sm text-muted-foreground">{prep.problem}</p>
      ) : (
        <>
          {prep.drugs.map(({ key, stock }) =>
            stock.kind === 'ask' ? (
              <WorkbenchDilutionStockField
                key={`${key}-${stock.need}`}
                ask={stock}
                onSave={(value, unit) => onStockSave(key, value, unit)}
              />
            ) : stock.kind === 'problem' ? (
              <p key={key} className="text-body-sm text-warning-text">
                {stock.issue}
              </p>
            ) : null
          )}
          <WorkbenchDilutionStripPreview prep={prep} svgId={`dilution-strip-${id}`} />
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

import type { ReactNode, Ref } from 'react';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, type LucideIcon } from 'lucide-react';

import { Button, Input, Select, Tooltip, type SelectOption } from '@shared/ui';

import { seriesTopWord } from '../../../../utils/dilutions/seriesNumbers';
import { nameKey, type SolvedBoard } from '../../../../utils/formulas/boardCalculation';
import { describeName } from '../../../../utils/formulas/nameDisplay';
import { seriesUnit } from '../../../../utils/plateMap/plateSeries';
import { inheritedSeriesValue } from '../../../../utils/plateMap/seriesValues';
import { DILUTION_FACTOR } from '../../../../utils/terms/termList';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';
import { WorkbenchSetting, WorkbenchSettingLabel } from '../../board/WorkbenchSetting';

import type { LabwareWords } from '../../../../utils/plateMap/labwareCatalog';
import type { SeriesFit, SeriesForm, SeriesPreview } from '../../../../utils/plateMap/seriesEdits';

interface WorkbenchWellSeriesFormProps {
  form: SeriesForm;
  isUnnamed: boolean;
  preview: SeriesPreview;
  board: SolvedBoard;
  firstFieldRef: Ref<HTMLInputElement>;
  onChange: (change: Partial<SeriesForm>) => void;
  onDone: () => void;
  onRemove: (() => void) | undefined;
  words: LabwareWords;
  existing: readonly SelectOption[];
  onPickExisting: (seriesId: string) => void;
  fit: SeriesFit | undefined;
  onFitChoice: (keepsPlanned: boolean) => void;
}

const DIRECTIONS: ReadonlyArray<[SeriesForm['direction'], LucideIcon, string]> = [
  ['right', ArrowRight, 'Left to right'],
  ['down', ArrowDown, 'Top to bottom'],
  ['left', ArrowLeft, 'Right to left'],
  ['up', ArrowUp, 'Bottom to top'],
];
const SUGGESTION_LIMIT = 6;
const STRONGEST_POINT_TINT = 0.35;
const FAINTEST_POINT_TINT = 0.06;
const LABEL = 'w-16 flex-none text-caption text-muted-foreground';
const LINK = 'ml-auto whitespace-nowrap text-caption text-primary hover:underline';
const LINKED_TEXT = 'whitespace-nowrap font-mono text-data-sm text-foreground';

function SeriesNotice({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-baseline gap-1.5 text-caption text-warning-text">
      <span aria-hidden className="h-1.5 w-1.5 flex-none bg-current" />
      {children}
    </p>
  );
}

function SeriesPoints({ preview }: { preview: Extract<SeriesPreview, { kind: 'points' }> }) {
  const chips = preview.tail === undefined ? preview.head : [...preview.head, preview.tail];
  const tint = (index: number) =>
    STRONGEST_POINT_TINT -
    ((STRONGEST_POINT_TINT - FAINTEST_POINT_TINT) * index) / Math.max(1, chips.length - 1);
  const chip = (text: string, index: number) => (
    <span
      key={index}
      className="border border-line-soft px-1.5 py-0.5 font-mono text-data-sm text-foreground"
      style={{ backgroundColor: `hsl(var(--primary) / ${tint(index)})` }}
    >
      {text}
    </span>
  );
  return (
    <span className="flex flex-wrap items-center gap-1">
      {preview.head.map(chip)}
      {preview.tail !== undefined && (
        <>
          <span className="text-muted-foreground">…</span>
          {chip(preview.tail, chips.length - 1)}
        </>
      )}
      {preview.unit && (
        <span className="ml-0.5 font-mono text-data-sm text-muted-foreground">{preview.unit}</span>
      )}
      {preview.blanks > 0 && (
        <span className="ml-1 text-caption text-muted-foreground">
          and {preview.blanks} left blank
        </span>
      )}
    </span>
  );
}

function nameSuggestions(board: SolvedBoard, typed: string) {
  const key = nameKey(typed);
  if (!/[a-z]/.test(key) || board.names.has(key)) return [];
  return [...board.names.values()]
    .filter(
      entry =>
        (entry.kind === 'value' || entry.kind === 'calculation') &&
        nameKey(entry.name).includes(key)
    )
    .slice(0, SUGGESTION_LIMIT)
    .map(entry => ({ name: entry.name, shown: describeName(board, entry).text }));
}

function linkedText(board: SolvedBoard, text: string) {
  const shown = describeName(board, { name: text });
  return shown.kind === 'value' || shown.kind === 'calculation' ? shown.text : undefined;
}

export function WorkbenchWellSeriesForm({
  form,
  isUnnamed,
  preview,
  board,
  firstFieldRef,
  onChange,
  onDone,
  onRemove,
  words,
  existing,
  onPickExisting,
  fit,
  onFitChoice,
}: WorkbenchWellSeriesFormProps) {
  const topLink = linkedText(board, form.top);
  const topWord = seriesTopWord(form, board);
  const topUnit = seriesUnit(form, board);
  const inheritedTop = inheritedSeriesValue(board.kinds, form, 'top');
  const inheritedFactor = inheritedSeriesValue(board.kinds, form, 'dilutionFactor');
  const dilutionFactorLink = linkedText(board, form.dilutionFactor);

  const suggestionsFor = (part: 'top' | 'dilutionFactor') => {
    const found = nameSuggestions(board, form[part]);
    return found.length > 0 ? (
      <div className="flex flex-wrap gap-1">
        {found.map(({ name, shown }) => (
          <button
            key={name}
            type="button"
            className="border border-line-soft px-2 py-0.5 text-caption text-foreground hover:border-primary/60"
            onClick={() => onChange({ [part]: name })}
          >
            {name} <span className="text-muted-foreground">{shown}</span>
          </button>
        ))}
      </div>
    ) : null;
  };

  return (
    <form
      className="flex flex-col gap-2 border-l-2 border-primary/60 bg-foreground/[0.025] px-3 py-2"
      aria-label="Dilution series"
      onSubmit={event => {
        event.preventDefault();
        onDone();
      }}
    >
      {form.seriesId === undefined && existing.length > 0 && (
        <div className="flex items-center gap-2">
          <span className={LABEL}>Use</span>
          <Select
            size="xs"
            isQuiet
            value={null}
            placeholder="A dilution already made"
            options={[...existing]}
            aria-label="Use a dilution already made"
            onChange={choice => choice !== null && onPickExisting(String(choice))}
            className="min-w-0 flex-1"
          />
        </div>
      )}
      {fit && (
        <div className="flex items-center gap-2 text-caption text-warning-text">
          {`${fit.fits} of ${fit.planned} fit`}
          <Button variant="ghost" size="xs" onClick={() => onFitChoice(true)}>
            {`Keep ${fit.planned}`}
          </Button>
          <Button variant="ghost" size="xs" onClick={() => onFitChoice(false)}>
            {`Use ${fit.fits}`}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        {form.isList ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <WorkbenchSettingLabel label="Values" />
            <Input
              ref={firstFieldRef}
              size="sm"
              fullWidth
              value={form.typedValues}
              aria-label="Values, separated by commas"
              placeholder="10:1, 5:1, 2.5:1, 1:1"
              spellCheck={false}
              onValueChange={typedValues => onChange({ typedValues })}
            />
          </div>
        ) : (
          <>
            <WorkbenchSetting label={topWord}>
              <WorkbenchAmountField
                size="sm"
                fitsText
                value={form.top}
                unit={topLink ? '' : topUnit}
                unitOptions={topLink ? [] : undefined}
                placeholder={inheritedTop?.value ?? "10, or a value's name"}
                label={topWord}
                inputRef={firstFieldRef}
                onValueChange={top => onChange({ top })}
                onUnitChange={unit => onChange({ unit })}
              />
              {topLink && <span className={LINKED_TEXT}>{topLink}</span>}
            </WorkbenchSetting>
            <WorkbenchSetting label={DILUTION_FACTOR.word}>
              <span className="font-mono text-data-sm">1:</span>
              <span className="w-24 flex-none">
                <Input
                  size="sm"
                  fullWidth
                  value={form.dilutionFactor}
                  aria-label={`${DILUTION_FACTOR.word}, 1 in`}
                  placeholder={inheritedFactor?.value ?? '3'}
                  spellCheck={false}
                  autoComplete="off"
                  onValueChange={dilutionFactor => onChange({ dilutionFactor })}
                />
              </span>
              {dilutionFactorLink && <span className={LINKED_TEXT}>{dilutionFactorLink}</span>}
            </WorkbenchSetting>
          </>
        )}
        <WorkbenchSetting label="Direction">
          {DIRECTIONS.map(([direction, Arrow, label]) => (
            <Tooltip content={label} key={direction}>
              <button
                type="button"
                aria-label={label}
                aria-pressed={form.direction === direction}
                className={`flex h-8 w-8 flex-none items-center justify-center border ${
                  form.direction === direction
                    ? 'border-primary/60 bg-primary/15 text-foreground'
                    : 'border-line-soft text-muted-foreground hover:text-foreground'
                }`}
                onClick={() => onChange({ direction })}
              >
                <Arrow aria-hidden className="h-4 w-4" />
              </button>
            </Tooltip>
          ))}
        </WorkbenchSetting>
      </div>
      {!form.isList && suggestionsFor('top')}
      {!form.isList && suggestionsFor('dilutionFactor')}
      <div className="flex items-center gap-2">
        {preview.kind === 'points' ? (
          <>
            <span className="whitespace-nowrap text-caption text-muted-foreground">
              {preview.count} {preview.count === 1 ? 'point' : 'points'}
            </span>
            <SeriesPoints preview={preview} />
          </>
        ) : (
          <span className="text-caption text-muted-foreground">{preview.text}</span>
        )}
        <button type="button" className={LINK} onClick={() => onChange({ isList: !form.isList })}>
          {form.isList ? 'Use Top and Dil. factor instead' : 'Type each value instead'}
        </button>
      </div>
      {!form.isList && !topUnit && !topLink && (
        <SeriesNotice>{`No unit yet: ${words.plural} show bare numbers.`}</SeriesNotice>
      )}
      {isUnnamed && <SeriesNotice>Name what&apos;s being diluted, above.</SeriesNotice>}
      <div className="flex justify-end gap-2">
        {onRemove && (
          <Button variant="ghost-danger" size="sm" onClick={onRemove}>
            Clear from the plate
          </Button>
        )}
        <Button type="submit" variant="ghost" size="sm">
          Done
        </Button>
      </div>
    </form>
  );
}

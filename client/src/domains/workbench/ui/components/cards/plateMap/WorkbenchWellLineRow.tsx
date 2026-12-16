import { useState, type Ref } from 'react';

import { type PlateLine, withGreekLetters } from '@odysseus/shared-schemas';
import { X } from 'lucide-react';

import { Input, Select, Tooltip, type SelectOption } from '@shared/ui';

import { oneOfList } from '../../../../utils/materials/instanceLists';
import { wellValueSuggestions } from '../../../../utils/plateMap/wellValueSuggestions';
import { upperLead } from '../../../../utils/values/valueNames';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';
import { WorkbenchMaterialSelector } from '../../board/WorkbenchMaterialSelector';
import { WorkbenchNameField } from '../../board/WorkbenchNameField';
import { WorkbenchNameSuggestionList } from '../../board/WorkbenchNameSuggestionList';

import { useRecoloring } from './useRecoloring';
import { WorkbenchColorSwatchButton } from './WorkbenchColorSwatchButton';
import { WorkbenchColorSwatchList } from './WorkbenchColorSwatchList';

import type { RatioRow } from '../../../../utils/plateMap/cellRatios';
import type { LabwareWords } from '../../../../utils/plateMap/labwareCatalog';
import type { IndicatorKind, ShownRole } from '../../../../utils/plateMap/plateLayers';
import type { NameElsewhere, WellRow } from '../../../../utils/plateMap/wellEdits';
import type { KnownName } from '../../../../utils/plateMap/wellValueSuggestions';

export interface WellInstancePick {
  materialName: string;
  listLabel: string;
  options: SelectOption[];
  chosenId: string | undefined;
  isMixed: boolean;
}

export interface WellSwatch {
  valueId: string;
  kind: IndicatorKind;
  color: string | undefined;
  owner: string;
}

interface WorkbenchWellLineRowProps {
  knownNames: readonly KnownName[];
  row: WellRow;
  instancePick: WellInstancePick | undefined;
  swatch: WellSwatch | undefined;
  lineName: string;
  lineOffers: readonly string[];
  wellsHolding: string | undefined;
  textPlaceholder: string;
  seriesText: string | undefined;
  isUnitMissing: boolean;
  autoRole: ShownRole | undefined;
  showsRole: boolean;
  canRemove: boolean;
  inputRef: Ref<HTMLInputElement> | undefined;
  sharedName: NameElsewhere | undefined;
  words: LabwareWords;
  ratio: RatioRow | undefined;
  onTextChange: (text: string) => void;
  onRenameEverywhere: () => void;
  onRenameLine: (name: string) => void;
  onPartnerChange: (lineId: string) => void;
  onAmountChange: (amount: string) => void;
  onAmountBlur: () => void;
  onUnitChange: (unit: string) => void;
  onRoleChange: (role: PlateLine['role']) => void;
  onToggleIndicatorPart: (part: IndicatorPart) => void;
  onRemove: () => void;
  seriesButtonRef: Ref<HTMLButtonElement> | undefined;
  onOpenSeries: () => void;
  onPickColor: (color: string) => void;
  onPickInstance: (instanceId: string) => void;
  onCreateInstance: (name: string) => void;
  onClearInstance: () => void;
}

type IndicatorPart = NonNullable<PlateLine['hiddenIndicators']>[number];

const INDICATOR_PARTS: ReadonlyArray<{ part: IndicatorPart; label: string }> = [
  { part: 'outline', label: 'Outline' },
  { part: 'bracket', label: 'Bracket' },
];

const REMOVE_SLOT = 'h-6 w-6 flex-none';
const NO_UNIT = 'whitespace-nowrap text-caption text-warning-text';
const NO_UNIT_TEXT = 'no unit';

const hasIndicatorParts = (role: ShownRole | PlateLine['role'] | undefined) =>
  role === 'band' || role === 'stripe';

const ROLE_LABELS: Readonly<Record<PlateLine['role'], string>> = {
  auto: 'Auto',
  fill: 'Fill',
  band: 'Band',
  stripe: 'Stripe',
  tag: 'Tag',
  caption: 'Caption',
  hover: 'Hover only',
};

export function WorkbenchWellLineRow({
  knownNames,
  row,
  instancePick,
  swatch,
  lineName,
  lineOffers,
  wellsHolding,
  textPlaceholder,
  seriesText,
  isUnitMissing,
  autoRole,
  showsRole,
  canRemove,
  inputRef,
  sharedName,
  words,
  ratio,
  onTextChange,
  onRenameEverywhere,
  onRenameLine,
  onPartnerChange,
  onAmountChange,
  onAmountBlur,
  onUnitChange,
  onRoleChange,
  onToggleIndicatorPart,
  onRemove,
  seriesButtonRef,
  onOpenSeries,
  onPickColor,
  onPickInstance,
  onCreateInstance,
  onClearInstance,
}: WorkbenchWellLineRowProps) {
  const recoloring = useRecoloring();
  const isRecoloring = recoloring.recoloringId !== undefined;
  // PITFALL: a showing tooltip takes Escape for itself, so the series button keeps its own quiet while focus returns to it.
  const isSeriesOpen = seriesButtonRef !== undefined;
  const [typedText, setTypedText] = useState<string>();
  const shownText = typedText ?? (instancePick ? instancePick.materialName : row.text);
  const suggestions = instancePick
    ? []
    : wellValueSuggestions(row.text, row.line?.values ?? [], knownNames);
  const one = instancePick && oneOfList(instancePick.listLabel);
  const swatchNote = swatch
    ? `${swatch.owner}'s color`
    : row.heldValues.length < 2
      ? 'Name it to pick a color'
      : instancePick && one
        ? `Several ${instancePick.listLabel.toLowerCase()} here. Select one ${one}'s wells to change its color.`
        : `Several here: ${row.heldValues.map(value => value.text).join(', ')}. Select one's wells to change its color.`;
  const roleOptions = Object.entries(ROLE_LABELS).map(([value, label]) => ({
    value,
    label: value === 'auto' && autoRole ? `Auto: ${ROLE_LABELS[autoRole].toLowerCase()}` : label,
  }));

  return (
    <div role="presentation" className="flex flex-col gap-1" onKeyDown={recoloring.closeOnEscape}>
      <span className="flex items-baseline gap-2 pl-7">
        <WorkbenchNameField
          name={lineName}
          shown={lineName || <span className="italic">Name this line</span>}
          label="Line name"
          placeholder="Name this line"
          className="text-label-xs text-muted-foreground"
          offers={lineOffers}
          offersLabel={`Put these ${words.plural} on`}
          onRename={onRenameLine}
        />
        {wellsHolding && <span className="text-caption text-muted-foreground">{wellsHolding}</span>}
      </span>
      <div className="flex items-center gap-3">
        <Tooltip content={swatchNote}>
          <span className="inline-flex flex-none">
            <WorkbenchColorSwatchButton
              label={swatch ? `Change ${swatch.owner}'s color` : swatchNote}
              kind={swatch?.kind ?? 'fill'}
              color={swatch?.color}
              isOpen={isRecoloring}
              isDisabled={!swatch}
              onToggle={event => swatch && recoloring.toggle(swatch.valueId, event)}
            />
          </span>
        </Tooltip>
        <span className="min-w-[9rem] flex-1">
          <Input
            ref={inputRef}
            size="sm"
            fullWidth
            value={shownText}
            placeholder={
              row.isTextMixed && !instancePick ? 'Mixed. Typing replaces all' : textPlaceholder
            }
            aria-label={`What is in these ${words.plural}`}
            spellCheck={false}
            autoComplete="off"
            onValueChange={text => {
              setTypedText(text);
              onTextChange(text);
            }}
            onBlur={event => {
              setTypedText(undefined);
              const typed = event.currentTarget.value;
              const converted = withGreekLetters(typed);
              const isUntouched = instancePick && typed === instancePick.materialName;
              if (converted !== typed && !isUntouched) onTextChange(converted);
            }}
          />
        </span>
        {instancePick && one && (
          <span className="block min-w-40 flex-none">
            <WorkbenchMaterialSelector
              label={`Which ${one}`}
              placeholder={instancePick.isMixed ? 'Mixed' : `which ${one}?`}
              newLabel={`New ${one}…`}
              example={`${upperLead(one)} 2`}
              options={instancePick.options}
              value={instancePick.chosenId}
              isQuiet={false}
              shouldTypeWhenEmpty={false}
              isInstanceSelector
              size="sm"
              clear={
                instancePick.chosenId !== undefined || instancePick.isMixed
                  ? { label: `No ${one}`, onClear: onClearInstance }
                  : undefined
              }
              onPick={onPickInstance}
              onCreate={onCreateInstance}
            />
          </span>
        )}
        {seriesText ? (
          <>
            <Tooltip content="Change this dilution" disabled={isSeriesOpen}>
              <button
                ref={seriesButtonRef}
                type="button"
                className="flex h-8 items-center whitespace-nowrap border border-line-soft px-2 font-mono text-data-sm text-foreground hover:border-primary/60"
                onClick={onOpenSeries}
              >
                {seriesText}
              </button>
            </Tooltip>
            {isUnitMissing && <span className={NO_UNIT}>{NO_UNIT_TEXT}</span>}
          </>
        ) : (
          <>
            <WorkbenchAmountField
              size="sm"
              value={row.amount}
              unit={row.unit}
              placeholder={row.isAmountMixed ? 'Mixed' : 'Amount'}
              onValueChange={onAmountChange}
              onValueBlur={onAmountBlur}
              onUnitChange={onUnitChange}
            />
            {isUnitMissing && <span className={NO_UNIT}>{NO_UNIT_TEXT}</span>}
            <Tooltip
              content={`Fill these ${words.plural} with a dilution or any stepped series`}
              disabled={isSeriesOpen}
            >
              <button
                ref={seriesButtonRef}
                type="button"
                className="text-caption text-primary hover:underline"
                onClick={onOpenSeries}
              >
                Dilution
              </button>
            </Tooltip>
          </>
        )}
        {showsRole && (
          <span className="inline-flex w-32 flex-none justify-end">
            {row.line && (
              <Tooltip
                content={`Show ${lineName || 'this line'} as… (every ${words.noun} on that line)`}
              >
                <span className="inline-flex">
                  <Select
                    size="xs"
                    isQuiet
                    options={roleOptions}
                    value={row.line.role}
                    aria-label={`Show ${lineName || 'this line'} as`}
                    onChange={next => onRoleChange(String(next) as PlateLine['role'])}
                    className="w-32"
                  />
                </span>
              </Tooltip>
            )}
          </span>
        )}
        {canRemove ? (
          <button
            type="button"
            aria-label={`Remove this line from these ${words.plural}`}
            className={`${REMOVE_SLOT} inline-flex items-center justify-center text-muted-foreground hover:text-danger-text`}
            onClick={onRemove}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span aria-hidden className={REMOVE_SLOT} />
        )}
      </div>
      {showsRole &&
        row.line &&
        hasIndicatorParts(row.line.role === 'auto' ? autoRole : row.line.role) && (
          <p className="flex items-center gap-1.5 pl-7 text-caption text-muted-foreground">
            Shows
            {INDICATOR_PARTS.map(({ part, label }) => {
              const isShown = !row.line?.hiddenIndicators?.includes(part);
              return (
                <button
                  key={part}
                  type="button"
                  aria-pressed={isShown}
                  className={`border px-1.5 ${
                    isShown
                      ? 'border-line-mid text-foreground'
                      : 'border-line-soft text-muted-foreground line-through'
                  } hover:border-primary/60`}
                  onClick={() => onToggleIndicatorPart(part)}
                >
                  {label}
                </button>
              );
            })}
          </p>
        )}
      {ratio && (
        <div className="flex items-center gap-1.5 pl-7 text-caption text-muted-foreground">
          {ratio.isMoi ? 'for' : 'to'}
          <Select
            size="xs"
            isQuiet
            value={ratio.chosenId}
            options={[
              {
                value: '',
                label: ratio.autoLabel
                  ? `Auto: ${ratio.autoLabel}`
                  : ratio.isMoi
                    ? 'Pick the cells'
                    : 'Pick the other cells',
              },
              ...ratio.choices.map(choice => ({ value: choice.lineId, label: choice.label })),
            ]}
            aria-label={ratio.isMoi ? 'The cells this MOI is for' : 'The cells this ratio is to'}
            className="w-40"
            onChange={choice => onPartnerChange(String(choice ?? ''))}
          />
          {ratio.workedOut && <span className="text-foreground">{ratio.workedOut}</span>}
        </div>
      )}
      {sharedName && (
        <p className="pl-7 text-caption text-muted-foreground">
          {sharedName.text} is also on {sharedName.wellCount}{' '}
          {sharedName.wellCount === 1 ? words.noun : words.plural}
          {sharedName.labwareName && ` on ${sharedName.labwareName}`} ·{' '}
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={onRenameEverywhere}
          >
            Rename everywhere
          </button>
        </p>
      )}
      {isRecoloring && swatch && (
        <WorkbenchColorSwatchList
          current={swatch.color}
          onPick={recoloring.closeOnPick(onPickColor)}
        />
      )}
      <WorkbenchNameSuggestionList
        suggestions={suggestions}
        onPick={text => {
          setTypedText(undefined);
          onTextChange(text);
        }}
      />
    </div>
  );
}

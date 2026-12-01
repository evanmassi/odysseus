import { Chip } from '@shared/ui';

import type { NameSuggestion } from '../../../../utils/materials/materialSuggestions';

interface WorkbenchMaterialNameSuggestionsProps {
  suggestions: readonly NameSuggestion[];
  typed: string;
  onPick: (text: string) => void;
}

interface SuggestionGroupProps extends WorkbenchMaterialNameSuggestionsProps {
  label: string;
}

const SUGGESTION_LABEL = 'mr-1 type-label text-label-2xs tracking-label-wide text-muted-foreground';
const NAME_CASE = 'normal-case !tracking-data';
const USED_BEFORE = 'You used this name before';
const USED_BEFORE_MARK = 'size-1.5 bg-success-text';

function SuggestionGroup({ label, suggestions, typed, onPick }: SuggestionGroupProps) {
  if (!suggestions.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className={SUGGESTION_LABEL}>{label}</span>
      {suggestions.map(({ name, text, source }) => (
        <Chip
          key={name}
          behavior="selectable"
          selected={text === typed}
          lead={source === 'yours' ? <span aria-hidden className={USED_BEFORE_MARK} /> : undefined}
          labelClassName={NAME_CASE}
          title={source === 'yours' ? USED_BEFORE : undefined}
          onMouseDown={event => event.preventDefault()}
          onSelect={() => onPick(text)}
        >
          {name}
        </Chip>
      ))}
    </span>
  );
}

export function WorkbenchMaterialNameSuggestions({
  suggestions,
  typed,
  onPick,
}: WorkbenchMaterialNameSuggestionsProps) {
  if (!suggestions.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5">
      <SuggestionGroup
        label="Did you mean"
        suggestions={suggestions.filter(suggestion => suggestion.source === 'spelling')}
        typed={typed}
        onPick={onPick}
      />
      <SuggestionGroup
        label="Known names"
        suggestions={suggestions.filter(suggestion => suggestion.source !== 'spelling')}
        typed={typed}
        onPick={onPick}
      />
    </div>
  );
}

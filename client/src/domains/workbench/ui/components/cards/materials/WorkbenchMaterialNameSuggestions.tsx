import { Button } from '@shared/ui';

import type { NameSuggestion } from '../../../../utils/materials/materialSuggestions';

interface WorkbenchMaterialNameSuggestionsProps {
  suggestions: readonly NameSuggestion[];
  onPick: (text: string) => void;
}

export function WorkbenchMaterialNameSuggestions({
  suggestions,
  onPick,
}: WorkbenchMaterialNameSuggestionsProps) {
  if (!suggestions.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-1 pb-1 pt-1.5 text-label-xs text-muted-foreground">
      Known names:
      {suggestions.map(({ name, text }) => (
        <Button
          key={name}
          variant="ghost-primary"
          size="xs"
          onMouseDown={event => event.preventDefault()}
          onClick={() => onPick(text)}
        >
          {name}
        </Button>
      ))}
    </p>
  );
}

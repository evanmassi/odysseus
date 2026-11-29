import { Button } from '@shared/ui';

interface WorkbenchMaterialNameSuggestionsProps {
  names: readonly string[];
  onPick: (name: string) => void;
}

export function WorkbenchMaterialNameSuggestions({
  names,
  onPick,
}: WorkbenchMaterialNameSuggestionsProps) {
  if (!names.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-1 pb-1 pt-1.5 text-label-xs text-muted-foreground">
      Known names:
      {names.map(name => (
        <Button
          key={name}
          variant="ghost-primary"
          size="xs"
          onMouseDown={event => event.preventDefault()}
          onClick={() => onPick(name)}
        >
          {name}
        </Button>
      ))}
    </p>
  );
}

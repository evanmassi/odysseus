interface SuggestedName {
  key: string;
  text: string;
  hint?: string;
}

interface WorkbenchNameSuggestionListProps {
  label?: string;
  suggestions: readonly SuggestedName[];
  onPick: (text: string) => void;
}

export function WorkbenchNameSuggestionList({
  label,
  suggestions,
  onPick,
}: WorkbenchNameSuggestionListProps) {
  if (!suggestions.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {label && <span className="text-caption text-muted-foreground">{label}</span>}
      {suggestions.map(({ key, text, hint }) => (
        <button
          key={key}
          type="button"
          className="border border-line-soft px-2 py-0.5 text-caption text-foreground hover:border-primary/60"
          onMouseDown={event => event.preventDefault()}
          onClick={() => onPick(text)}
        >
          {text}
          {hint && <span className="ml-1.5 text-muted-foreground">{hint}</span>}
        </button>
      ))}
    </div>
  );
}

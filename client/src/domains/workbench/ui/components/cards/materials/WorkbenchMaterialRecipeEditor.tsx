import { useMemo, useState } from 'react';

import { X } from 'lucide-react';

import { Tooltip } from '@shared/ui';
import { CONCENTRATION_UNIT_IDS } from '@shared/utils/unitOptions';

import { useMaterialKnowledge } from '../../../../hooks/useMaterialKnowledge';
import { REMOVED_FROM_MATERIALS } from '../../../../utils/materials/materialLookup';
import { parseValueLine } from '../../../../utils/values/valueLines';
import { unitChoices } from '../../../../utils/values/valueUnits';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';

import type { MaterialKnowledge } from '../../../../utils/materials/materialGuesser';
import type { RecipeLine } from '../../../../utils/materials/materialRecipe';

interface WorkbenchMaterialRecipeEditorProps {
  lines: readonly RecipeLine[];
  note: string;
  onAdd: (text: string, known: MaterialKnowledge) => void;
  onAmountChange: (entryId: string, amount: string) => void;
  onUnitChange: (entryId: string, unit: string) => void;
  onRemove: (entryId: string) => void;
  onNoteChange: (note: string) => void;
}

const FIELD = 'text-body-sm text-foreground placeholder:text-muted-foreground';
const RECIPE_UNIT_OPTIONS = unitChoices(CONCENTRATION_UNIT_IDS);

export function WorkbenchMaterialRecipeEditor({
  lines,
  note,
  onAdd,
  onAmountChange,
  onUnitChange,
  onRemove,
  onNoteChange,
}: WorkbenchMaterialRecipeEditorProps) {
  const [draft, setDraft] = useState('');
  const ingredientNames = useMemo(() => {
    const ingredient = parseValueLine(draft)?.name;
    return ingredient ? [ingredient] : [];
  }, [draft]);
  const known = useMaterialKnowledge(ingredientNames);

  return (
    <div className="flex min-w-80 flex-col gap-1.5 whitespace-normal py-1">
      {lines.map(({ entry, ingredient }) => (
        <div key={entry.id} data-focus-item className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate">
            {ingredient ? (
              ingredient.name.trim()
            ) : (
              <span className="italic text-muted-foreground">{REMOVED_FROM_MATERIALS}</span>
            )}
          </span>
          <WorkbenchAmountField
            size="inline"
            value={entry.amount}
            unit={entry.unit}
            unitOptions={RECIPE_UNIT_OPTIONS}
            placeholder="0"
            label={`Amount of ${ingredient?.name ?? 'ingredient'} in the mix`}
            onValueChange={amount => onAmountChange(entry.id, amount)}
            onUnitChange={unit => onUnitChange(entry.id, unit)}
          />
          <Tooltip content="Remove from the recipe">
            <button
              type="button"
              aria-label={`Remove ${ingredient?.name ?? 'this ingredient'} from the recipe`}
              className="text-muted-foreground hover:text-danger-text"
              onClick={() => onRemove(entry.id)}
            >
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
      ))}
      <span className="inline-edit">
        <input
          value={draft}
          placeholder="Add an ingredient: IL-6 20 µg/mL"
          aria-label="Add an ingredient"
          spellCheck={false}
          autoComplete="off"
          className={`${FIELD} w-full`}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter' || !draft.trim()) return;
            event.preventDefault();
            onAdd(draft, known);
            setDraft('');
          }}
        />
      </span>
      <span className="inline-edit">
        <input
          value={note}
          placeholder="Note (optional)"
          aria-label="Recipe note"
          className={`${FIELD} w-full text-muted-foreground`}
          onChange={event => onNoteChange(event.target.value)}
        />
      </span>
    </div>
  );
}

import { Tooltip } from '@shared/ui';

import { useFluorCatalog } from '../../../../hooks/useFluorCatalog';
import { fluorEmissionColor } from '../../../../utils/fluors/fluorCatalog';
import { displayValue } from '../../../../utils/formulas/quantities';
import { workedCountsByKey } from '../../../../utils/materials/cellCounts';
import { CONJUGATE_FIELD } from '../../../../utils/materials/conjugateConflicts';
import { fieldUnit } from '../../../../utils/materials/materialCatalog';
import { RECIPE_FIELD, materialText } from '../../../../utils/materials/materialItems';
import { displayNameOf } from '../../../../utils/materials/materialLookup';
import { LOT_FIELD } from '../../../../utils/materials/materialLots';
import { FLUOR_SQUARE } from '../flowCytometry/flowCytometryTableStyles';

import { MATERIAL_WARNING_TEXT } from './materialTableStyles';
import { WorkbenchMaterialCellField } from './WorkbenchMaterialCellField';
import { WorkbenchMaterialEditableCell } from './WorkbenchMaterialEditableCell';
import { WorkbenchMaterialRecipeEditor } from './WorkbenchMaterialRecipeEditor';

import type { MaterialCellEditing } from './useMaterialCellEditing';
import type { MaterialRowActions } from './WorkbenchMaterialRow';
import type { RecipeLine } from '../../../../utils/materials/materialRecipe';
import type { FieldDefinition, MaterialItem } from '@odysseus/shared-schemas';

type FieldCellActions = Pick<
  MaterialRowActions,
  'writeField' | 'setUnit' | 'suggest' | 'addRecipeLine' | 'editRecipeEntry' | 'removeRecipeEntry'
>;

interface WorkbenchMaterialFieldCellProps {
  item: MaterialItem;
  definition: FieldDefinition;
  recipe: readonly RecipeLine[];
  hasConjugateConflict: boolean;
  inheritedLot: string;
  editing: MaterialCellEditing;
  actions: FieldCellActions;
  onFillDown: () => void;
}

const localToday = (): string => new Date().toLocaleDateString('en-CA');
const isPastDate = (value: string) => !!value.trim() && value < localToday();

export function WorkbenchMaterialFieldCell({
  item,
  definition,
  recipe,
  hasConjugateConflict,
  inheritedLot,
  editing,
  actions,
  onFillDown,
}: WorkbenchMaterialFieldCellProps) {
  const fluors = useFluorCatalog();
  const cell = { itemId: item.id, key: definition.key };
  if (definition.key === RECIPE_FIELD) {
    const ingredients = recipe
      .map(({ ingredient }) => ingredient && displayNameOf(ingredient))
      .filter(Boolean)
      .join(', ');
    const note = (item.values[RECIPE_FIELD] ?? '').trim();
    const recipeTooltip = (
      <div className="flex flex-col gap-0.5">
        <b className="text-foreground">{item.name.trim()}:</b>
        {recipe.map(({ entry, ingredient }) => (
          <span key={entry.id} className="pl-3">
            {ingredient?.name.trim() ?? 'Removed from Materials'} ·{' '}
            {entry.amount.trim() ? displayValue(entry.amount, entry.unit) : 'amount not set'}
          </span>
        ))}
        {note && <span className="pt-1 text-muted-foreground">{note}</span>}
      </div>
    );
    return (
      <WorkbenchMaterialEditableCell
        cell={cell}
        editing={editing}
        display={
          ingredients ? (
            <Tooltip content={recipeTooltip}>
              <span className="cursor-pointer border-b border-dotted border-primary/50 text-primary">
                {ingredients}
              </span>
            </Tooltip>
          ) : (
            materialText(item, definition)
          )
        }
        editor={() => (
          <WorkbenchMaterialRecipeEditor
            lines={recipe}
            note={item.values[RECIPE_FIELD] ?? ''}
            onAdd={text => actions.addRecipeLine(item.id, text)}
            onAmountChange={(entryId, amount) =>
              actions.editRecipeEntry(item.id, entryId, { amount })
            }
            onUnitChange={(entryId, unit) => actions.editRecipeEntry(item.id, entryId, { unit })}
            onRemove={entryId => actions.removeRecipeEntry(item.id, entryId)}
            onNoteChange={text => actions.writeField(item.id, definition, text)}
          />
        )}
        onFillDown={onFillDown}
      />
    );
  }
  const isShown = item.shownFields.includes(definition.key);
  const shown = isShown ? materialText(item, definition) : '';
  const worked = shown ? undefined : workedCountsByKey(item.values).get(definition.key);
  const kitLot = !shown && definition.key === LOT_FIELD ? inheritedLot : '';
  const isExpired = !!definition.warnsWhenPast && isPastDate(shown);
  const tone =
    definition.key === CONJUGATE_FIELD && hasConjugateConflict
      ? MATERIAL_WARNING_TEXT
      : isExpired
        ? 'text-danger-text'
        : '';
  return (
    <WorkbenchMaterialEditableCell
      cell={cell}
      editing={editing}
      className={`${tone} ${definition.kind === 'number' ? 'text-right' : ''}`}
      display={
        kitLot ? (
          <Tooltip content="The kit's lot; type one to give this part its own">
            <span className="italic text-muted-foreground">{kitLot}</span>
          </Tooltip>
        ) : worked ? (
          <Tooltip content={`Worked out: ${worked.working}`}>
            <span className="italic text-muted-foreground">
              {displayValue(worked.text, fieldUnit(item, definition))}
            </span>
          </Tooltip>
        ) : definition.key === CONJUGATE_FIELD && shown ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className={FLUOR_SQUARE}
              style={{
                backgroundColor:
                  fluorEmissionColor(fluors, shown) ?? 'hsl(var(--muted-foreground))',
              }}
            />
            {shown}
          </span>
        ) : (
          shown
        )
      }
      editor={() => (
        <WorkbenchMaterialCellField
          item={item}
          definition={definition}
          placeholder={kitLot || worked?.text}
          isExpired={isExpired}
          suggestions={typed => actions.suggest(item.id, definition.key, typed)}
          onValueChange={value => actions.writeField(item.id, definition, value)}
          onUnitChange={unit => actions.setUnit(item.id, definition.key, unit)}
        />
      )}
      onFillDown={onFillDown}
    />
  );
}

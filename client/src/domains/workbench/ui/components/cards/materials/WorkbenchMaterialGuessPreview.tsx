import { Button } from '@shared/ui';
import { FIELD_LABEL_COMPACT } from '@shared/ui/components/inputs/fieldLabelClass';

import { materialFields } from '../../../../utils/materials/materialCatalog';
import { materialText } from '../../../../utils/materials/materialItems';
import { ALREADY_LISTED } from '../../board/alreadyListedClass';

import { WorkbenchMaterialTypeSelector } from './WorkbenchMaterialTypeSelector';

import type { MaterialTypeSelection } from './materialSelectOptions';
import type { MaterialPreview } from './useMaterialAdding';
import type { MaterialItem } from '@odysseus/shared-schemas';

interface WorkbenchMaterialGuessPreviewProps {
  typed: string;
  preview: MaterialPreview | undefined;
  pendingAlreadyListed: MaterialItem | undefined;
  customGroups: readonly string[];
  onChooseKind: (kind: MaterialTypeSelection) => void;
  onNewGroup: () => void;
  onResolveAlreadyListed: (isKeptBoth: boolean) => void;
}

type GuessCardProps = Omit<
  WorkbenchMaterialGuessPreviewProps,
  'preview' | 'pendingAlreadyListed' | 'onResolveAlreadyListed'
> & { preview: MaterialPreview };

const CARD = 'border-l-2 bg-foreground/[0.025] px-3 py-2.5 text-body-sm';
const CARD_EDGE = 'border-primary/60';
const CARD_EDGE_ALREADY_LISTED = 'border-warning-bg/70';
const SECONDARY_TEXT = 'text-muted-foreground';

function AlreadyListedChoice({
  item,
  onResolve,
}: {
  item: MaterialItem;
  onResolve: (isKeptBoth: boolean) => void;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={ALREADY_LISTED}>{item.name} is already listed.</span>
      <Button variant="ghost" size="xs" onClick={() => onResolve(false)}>
        Merge
      </Button>
      <Button variant="ghost" size="xs" onClick={() => onResolve(true)}>
        Keep both
      </Button>
      <span className={`italic ${SECONDARY_TEXT}`}>
        Merge fills its blank fields from what you typed.
      </span>
    </p>
  );
}

function GuessCard({ typed, preview, customGroups, onChooseKind, onNewGroup }: GuessCardProps) {
  const {
    guess,
    row: { item, isSetAside },
    alreadyListed,
  } = preview;
  const filled = materialFields(item).filter(
    definition => item.shownFields.includes(definition.key) && item.values[definition.key]?.trim()
  );
  return (
    <>
      {alreadyListed && (
        <p className={`mb-1.5 ${ALREADY_LISTED}`}>
          {isSetAside
            ? `${alreadyListed.name} was set aside. Enter restores it`
            : `${alreadyListed.name} is already listed`}
        </p>
      )}
      <div className="flex items-center gap-3">
        <WorkbenchMaterialTypeSelector
          kind={guess}
          customGroups={customGroups}
          className="font-semibold"
          onChoose={onChooseKind}
          onNewGroup={onNewGroup}
        />
        {guess.name !== typed.trim() && (
          <span className={`min-w-0 truncate ${SECONDARY_TEXT}`}>
            filed as <span className="text-foreground">{guess.name}</span>
          </span>
        )}
        <span className="ml-auto flex-none font-mono text-label-2xs uppercase tracking-label-wide text-foreground/40">
          Enter to add
        </span>
      </div>
      {filled.length > 0 && (
        <dl className="mt-2.5 flex flex-wrap gap-x-8 gap-y-2">
          {filled.map(definition => (
            <div key={definition.key} className="min-w-0 max-w-64">
              <dt className={FIELD_LABEL_COMPACT}>{definition.label}</dt>
              <dd className="break-words text-foreground">{materialText(item, definition)}</dd>
            </div>
          ))}
        </dl>
      )}
      {guess.why && <p className={`mt-2 italic ${SECONDARY_TEXT}`}>{guess.why}</p>}
    </>
  );
}

export function WorkbenchMaterialGuessPreview({
  preview,
  pendingAlreadyListed,
  onResolveAlreadyListed,
  ...cardProps
}: WorkbenchMaterialGuessPreviewProps) {
  if (!pendingAlreadyListed && !preview) return null;
  const edge =
    (pendingAlreadyListed ?? preview?.alreadyListed) ? CARD_EDGE_ALREADY_LISTED : CARD_EDGE;
  return (
    <div className={`${CARD} ${edge}`}>
      {pendingAlreadyListed ? (
        <AlreadyListedChoice item={pendingAlreadyListed} onResolve={onResolveAlreadyListed} />
      ) : (
        preview && <GuessCard {...cardProps} preview={preview} />
      )}
    </div>
  );
}

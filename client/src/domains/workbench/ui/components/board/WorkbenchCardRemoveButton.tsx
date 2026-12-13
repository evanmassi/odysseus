import { useState } from 'react';

import { Trash2 } from 'lucide-react';

import { Tooltip } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { shownItemTitle } from '../../../utils/cards/createCard';
import {
  removalMessage,
  removalTitle,
  removePermanently,
} from '../../../utils/cards/permanentRemoval';

import { CARD_HEADER_DANGER_BUTTON } from './cardHeaderStyles';

import type { FlowCytometryPanelCard, NoteCard } from '@odysseus/shared-schemas';

type CardWithRemoveButton = FlowCytometryPanelCard | NoteCard;

interface WorkbenchCardRemoveButtonProps {
  card: CardWithRemoveButton;
}

const BUTTON_LABELS: Readonly<Record<CardWithRemoveButton['type'], string>> = {
  flowCytometryPanel: 'Remove this panel',
  note: 'Remove this note',
};

export function WorkbenchCardRemoveButton({ card }: WorkbenchCardRemoveButtonProps) {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const shownTitle = useWorkbenchStore(state => shownItemTitle(state.protocol, card));
  const [isConfirming, setIsConfirming] = useState(false);
  if (shownTitle === undefined) return null;
  const buttonLabel = BUTTON_LABELS[card.type];
  return (
    <>
      <Tooltip content={buttonLabel}>
        <button
          type="button"
          className={CARD_HEADER_DANGER_BUTTON}
          aria-label={buttonLabel}
          onClick={() => setIsConfirming(true)}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </Tooltip>
      <ConfirmDialog
        isOpen={isConfirming}
        variant="danger"
        title={removalTitle(card.type)}
        message={removalMessage(card.type, shownTitle)}
        confirmText="Remove"
        onConfirm={() => {
          setIsConfirming(false);
          updateProtocol(draft => removePermanently(draft, card.type, card.shows));
        }}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  );
}

import { useState } from 'react';

import { Trash2 } from 'lucide-react';

import { Tooltip } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import {
  removalMessage,
  removalTitle,
  type RemovableType,
} from '../../../utils/cards/permanentRemoval';

import { CARD_HEADER_DANGER_BUTTON } from './cardHeaderStyles';

interface WorkbenchCardRemoveButtonProps {
  type: RemovableType;
  buttonLabel: string;
  shownTitle: string;
  onRemove: () => void;
}

export function WorkbenchCardRemoveButton({
  type,
  buttonLabel,
  shownTitle,
  onRemove,
}: WorkbenchCardRemoveButtonProps) {
  const [isConfirming, setIsConfirming] = useState(false);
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
        title={removalTitle(type)}
        message={removalMessage(type, shownTitle)}
        confirmText="Remove"
        onConfirm={() => {
          setIsConfirming(false);
          onRemove();
        }}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  );
}

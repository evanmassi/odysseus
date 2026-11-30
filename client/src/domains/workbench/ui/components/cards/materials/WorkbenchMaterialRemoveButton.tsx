import { Trash2 } from 'lucide-react';

import { Button, Tooltip } from '@shared/ui';

import { ROW_ACTION, ROW_ICON } from './materialTableStyles';

interface WorkbenchMaterialRemoveButtonProps {
  name: string;
  onRemove: () => void;
}

export function WorkbenchMaterialRemoveButton({
  name,
  onRemove,
}: WorkbenchMaterialRemoveButtonProps) {
  return (
    <Tooltip content="Remove">
      <Button
        variant="ghost-danger"
        size="xs"
        iconOnly
        className={ROW_ACTION}
        aria-label={`Remove ${name}`}
        onClick={onRemove}
      >
        <Trash2 className={ROW_ICON} />
      </Button>
    </Tooltip>
  );
}

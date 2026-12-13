import { Plus, X } from 'lucide-react';

import { Button, Tooltip } from '@shared/ui';

import {
  materialCount,
  reviewActionLabel,
  type MaterialReviewRow,
} from '../../../../utils/materials/materialReview';

import {
  MATERIAL_CELL,
  MATERIAL_NAME,
  MATERIAL_TABLE,
  materialRowClass,
} from './materialTableStyles';
import { WorkbenchMaterialTypeSelector } from './WorkbenchMaterialTypeSelector';

import type { MaterialTypeSelection } from './materialSelectOptions';
import type { PasteReview } from './useMaterialAdding';

interface WorkbenchMaterialPastePanelProps {
  paste: PasteReview;
  customGroups: readonly string[];
  onChooseKind: (index: number, kind: MaterialTypeSelection) => void;
  onNewGroup: (index: number) => void;
  onToggleKeep: (index: number) => void;
  onRemoveRow: (index: number) => void;
  onAdd: () => void;
  onCancel: () => void;
}

const PASTE_CELL = `${MATERIAL_CELL} !py-1`;

const choiceOf = (row: MaterialReviewRow) =>
  row.isSetAside
    ? { label: 'Restore', outcome: 'will restore' }
    : { label: 'Merge', outcome: 'will merge' };

export function WorkbenchMaterialPastePanel({
  paste,
  customGroups,
  onChooseKind,
  onNewGroup,
  onToggleKeep,
  onRemoveRow,
  onAdd,
  onCancel,
}: WorkbenchMaterialPastePanelProps) {
  const placeOf = (row: MaterialReviewRow) => {
    if (row.isSetAside) return 'Set aside';
    return paste.rows.some(earlier => earlier.item.id === row.alreadyListedId)
      ? 'Also earlier in this paste'
      : 'Already listed';
  };

  return (
    <div className="mt-3.5 max-w-4xl">
      <p className="mb-1.5 text-body-sm text-muted-foreground">
        {materialCount(paste.rows.length)} from {paste.source}. Check them, then add.
      </p>
      <table className={MATERIAL_TABLE}>
        <tbody>
          {paste.rows.map((row, index) => (
            <tr key={row.item.id} data-focus-item className={materialRowClass(index)}>
              <td className={`${PASTE_CELL} ${MATERIAL_NAME}`}>{row.item.name}</td>
              <td className={PASTE_CELL}>
                <WorkbenchMaterialTypeSelector
                  kind={row.item}
                  customGroups={customGroups}
                  onChoose={kind => onChooseKind(index, kind)}
                  onNewGroup={() => onNewGroup(index)}
                />
              </td>
              <td className={`${PASTE_CELL} text-muted-foreground`}>
                {row.alreadyListedId ? (
                  <>
                    <span className="font-semibold text-warning-text">
                      {placeOf(row)}: {row.isKeptBoth ? 'keeping both' : choiceOf(row).outcome}
                    </span>
                    <Button variant="ghost" size="xs" onClick={() => onToggleKeep(index)}>
                      {row.isKeptBoth ? choiceOf(row).label : 'Keep both'}
                    </Button>
                  </>
                ) : (
                  <span className="italic">{row.why}</span>
                )}
              </td>
              <td className="w-px px-2 text-right">
                <Tooltip content="Remove from the list">
                  <Button
                    variant="ghost"
                    size="xs"
                    iconOnly
                    aria-label={`Remove ${row.item.name} from the list`}
                    onClick={() => onRemoveRow(index)}
                  >
                    <X aria-hidden className="h-3.5 w-3.5" />
                  </Button>
                </Tooltip>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2.5 flex items-center gap-2.5">
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Plus aria-hidden className="h-3.5 w-3.5" />}
          onClick={onAdd}
        >
          {reviewActionLabel(paste.rows)}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

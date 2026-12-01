import { useRef, useState } from 'react';

import { useFocusLeave } from '../../../../hooks/useFocusLeave';
import { ADD_BAR_WIDTH, WorkbenchAddBar } from '../../board/WorkbenchAddBar';

import { WorkbenchMaterialGuessPanel } from './WorkbenchMaterialGuessPanel';
import { WorkbenchMaterialGuessPreview } from './WorkbenchMaterialGuessPreview';
import { WorkbenchMaterialNameSuggestions } from './WorkbenchMaterialNameSuggestions';
import { WorkbenchMaterialPastePanel } from './WorkbenchMaterialPastePanel';

import type { MaterialAdding } from './useMaterialAdding';
import type { MaterialItem } from '@odysseus/shared-schemas';

export type NewGroupTarget = { place: 'guess' } | { place: 'paste'; index: number };

interface WorkbenchMaterialAddBarProps {
  adding: MaterialAdding;
  items: readonly MaterialItem[];
  customGroups: readonly string[];
  onNewGroup: (target: NewGroupTarget) => void;
}

export function WorkbenchMaterialAddBar({
  adding,
  items,
  customGroups,
  onNewGroup,
}: WorkbenchMaterialAddBarProps) {
  const addBarRef = useRef<HTMLDivElement>(null);
  const [isGuessOpen, setIsGuessOpen] = useState(false);
  const leave = useFocusLeave(() => setIsGuessOpen(false));
  const pendingAlreadyListed = items.find(
    item => item.id === adding.pendingAlreadyListed?.alreadyListedId
  );
  const hasGuess =
    !adding.paste &&
    (adding.nameSuggestions.length > 0 || !!adding.preview || !!pendingAlreadyListed);

  return (
    <div className="mb-6">
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- focus entering and leaving bubbles up from the add bar and its floating guess */}
      <div
        ref={addBarRef}
        className={ADD_BAR_WIDTH}
        onFocus={() => {
          leave.onFocus();
          setIsGuessOpen(true);
        }}
        onBlur={leave.onBlur}
      >
        <WorkbenchAddBar
          value={adding.text}
          placeholder="e.g. RPMI 1640, or paste a list"
          itemLabel="Material"
          inputRef={adding.inputRef}
          onValueChange={adding.changeText}
          onSubmit={adding.submit}
          onEscape={adding.clear}
          onPaste={event => {
            if (adding.pasteText(event.clipboardData.getData('text'))) event.preventDefault();
          }}
        />
        {isGuessOpen && hasGuess && (
          <WorkbenchMaterialGuessPanel anchorRef={addBarRef}>
            <WorkbenchMaterialNameSuggestions
              suggestions={adding.nameSuggestions}
              typed={adding.text}
              onPick={adding.pickName}
            />
            <WorkbenchMaterialGuessPreview
              typed={adding.text}
              preview={adding.preview}
              pendingAlreadyListed={pendingAlreadyListed}
              customGroups={customGroups}
              onChooseKind={adding.chooseKind}
              onNewGroup={() => onNewGroup({ place: 'guess' })}
              onResolveAlreadyListed={adding.resolveAlreadyListed}
            />
          </WorkbenchMaterialGuessPanel>
        )}
      </div>
      {adding.paste && (
        <WorkbenchMaterialPastePanel
          paste={adding.paste}
          customGroups={customGroups}
          onChooseKind={adding.setPasteRowKind}
          onNewGroup={index => onNewGroup({ place: 'paste', index })}
          onToggleKeep={adding.togglePasteKeep}
          onRemoveRow={adding.removePasteRow}
          onAdd={adding.addPasted}
          onCancel={adding.cancelPaste}
        />
      )}
    </div>
  );
}

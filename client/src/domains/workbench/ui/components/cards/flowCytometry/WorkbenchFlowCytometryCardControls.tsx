import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { removeFlowCytometryPanel } from '../../../../utils/flowCytometry/flowCytometryPanel';
import { WorkbenchCardRemoveButton } from '../../board/WorkbenchCardRemoveButton';

import type { FlowCytometryPanelCard } from '@odysseus/shared-schemas';

interface WorkbenchFlowCytometryCardControlsProps {
  card: FlowCytometryPanelCard;
}

export function WorkbenchFlowCytometryCardControls({
  card,
}: WorkbenchFlowCytometryCardControlsProps) {
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const title = useWorkbenchStore(
    state => state.protocol.flowCytometryPanels.find(panel => panel.id === card.shows)?.title
  );
  if (title === undefined) return null;
  return (
    <WorkbenchCardRemoveButton
      type="flowCytometryPanel"
      buttonLabel="Remove this panel"
      shownTitle={title}
      onRemove={() => updateProtocol(draft => removeFlowCytometryPanel(draft, card.shows))}
    />
  );
}

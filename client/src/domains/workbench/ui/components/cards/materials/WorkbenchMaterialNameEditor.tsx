import { useEffect, useState } from 'react';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';

interface WorkbenchMaterialNameEditorProps {
  itemId: string;
  name: string;
  isNameTaken: boolean;
  onRename: (name: string) => void;
}

export function WorkbenchMaterialNameEditor({
  itemId,
  name,
  isNameTaken,
  onRename,
}: WorkbenchMaterialNameEditorProps) {
  const rememberName = useMaterialMemoryStore(state => state.rememberName);
  const [nameBefore] = useState(name);

  useEffect(
    () => () => {
      const nameAfter = useWorkbenchStore
        .getState()
        .protocol.materials.items.find(item => item.id === itemId)?.name;
      if (nameAfter !== undefined) rememberName(nameBefore, nameAfter);
    },
    [itemId, nameBefore, rememberName]
  );

  return (
    <input
      value={name}
      aria-invalid={isNameTaken}
      placeholder="Name"
      aria-label="Material name"
      spellCheck={false}
      className="inline-edit-field font-semibold"
      onChange={event => onRename(event.target.value)}
    />
  );
}

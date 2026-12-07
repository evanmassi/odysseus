import { useEffect, useState } from 'react';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { nameOverKit, nameUnderKit } from '../../../../utils/materials/usualKitParts';

interface WorkbenchMaterialNameEditorProps {
  itemId: string;
  name: string;
  kitPrefix: string;
  isNameTaken: boolean;
  onRename: (name: string) => void;
}

export function WorkbenchMaterialNameEditor({
  itemId,
  name,
  kitPrefix,
  isNameTaken,
  onRename,
}: WorkbenchMaterialNameEditorProps) {
  const rememberName = useMaterialMemoryStore(state => state.rememberName);
  const [nameBefore] = useState(name);
  const [prefixBefore] = useState(kitPrefix);
  const [typed, setTyped] = useState(() => nameUnderKit(name, prefixBefore));

  useEffect(
    () => () => {
      const nameAfter = useWorkbenchStore
        .getState()
        .protocol.materials.items.find(item => item.id === itemId)?.name;
      if (nameAfter !== undefined) rememberName(nameBefore, nameAfter);
    },
    [itemId, nameBefore, rememberName]
  );

  const commit = () => {
    const renamed = nameOverKit(typed, name, prefixBefore);
    if (renamed !== name) onRename(renamed);
  };

  return (
    <input
      value={typed}
      aria-invalid={isNameTaken}
      placeholder="Name"
      aria-label="Material name"
      spellCheck={false}
      className="inline-edit-field font-semibold"
      onChange={event => setTyped(event.target.value)}
      onBlur={commit}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === 'Escape') commit();
      }}
    />
  );
}

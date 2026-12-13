import { useEffect, useState } from 'react';

import { withGreekLetters } from '@odysseus/shared-schemas';

import { useTypedText } from '../../../../hooks/useTypedText';
import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore, whileProtocolStaysOpen } from '../../../../stores/workbenchStore';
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
  const nameBox = useTypedText(typed => {
    const renamed = withGreekLetters(nameOverKit(typed, name, prefixBefore));
    if (renamed !== name) onRename(renamed);
  });

  // PITFALL: this must stay below useTypedText, whose unmount save has to land before the name is remembered.
  useEffect(
    () =>
      whileProtocolStaysOpen(() => {
        const nameAfter = useWorkbenchStore
          .getState()
          .protocol.materials.items.find(item => item.id === itemId)?.name;
        if (nameAfter !== undefined) rememberName(nameBefore, nameAfter);
      }),
    [itemId, nameBefore, rememberName]
  );

  return (
    <input
      value={nameBox.typed ?? nameUnderKit(name, prefixBefore)}
      aria-invalid={isNameTaken}
      placeholder="Name"
      aria-label="Material name"
      spellCheck={false}
      className="inline-edit-field font-semibold"
      onChange={event => nameBox.type(event.target.value)}
      onBlur={nameBox.finish}
      onKeyDown={event => {
        if (event.key === 'Enter') nameBox.finish();
        if (event.key === 'Escape') nameBox.discard();
      }}
    />
  );
}

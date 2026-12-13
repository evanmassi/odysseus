import { useEffect, useRef, useState } from 'react';

import { useWorkbenchStore, whileProtocolStaysOpen } from '../../../../stores/workbenchStore';
import { followWellEdit } from '../../../../utils/materials/renameFollowing';
import { heldNames, type HeldName } from '../../../../utils/plateMap/wellEdits';

const NOTHING_HELD: ReadonlyMap<string, HeldName> = new Map();

function heldNow(plateMapId: string, keys: ReadonlySet<string>): ReadonlyMap<string, HeldName> {
  const plateMap = useWorkbenchStore
    .getState()
    .protocol.plateMaps.find(candidate => candidate.id === plateMapId);
  return plateMap && keys.size ? heldNames(plateMap, [...keys]) : NOTHING_HELD;
}

export function useWellEditSession(
  plateMapId: string,
  keys: ReadonlySet<string>,
  isEditorOpen: boolean
) {
  const [startedNames, setStartedNames] = useState(NOTHING_HELD);
  const heldBeforeTyping = useRef<ReadonlyMap<string, HeldName>>();

  useEffect(() => {
    const startedNow = isEditorOpen
      ? (heldBeforeTyping.current ?? heldNow(plateMapId, keys))
      : NOTHING_HELD;
    heldBeforeTyping.current = undefined;
    setStartedNames(startedNow);
    const keyList = [...keys];
    return whileProtocolStaysOpen(() => {
      if (!startedNow.size) return;
      useWorkbenchStore
        .getState()
        .updateProtocol(draft => followWellEdit(draft, plateMapId, startedNow, keyList));
    });
  }, [plateMapId, keys, isEditorOpen]);

  const startBeforeTyping = () => {
    if (!isEditorOpen) heldBeforeTyping.current = heldNow(plateMapId, keys);
  };

  return { startedNames, startBeforeTyping };
}

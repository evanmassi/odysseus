import { render } from '@testing-library/react';
import { produce } from 'immer';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { materialFromGuess } from '../../../../utils/materials/materialItems';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/materialMemory';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchMaterialNameEditor } from './WorkbenchMaterialNameEditor';

const protocolNaming = (name: string) =>
  produce(blankProtocol(), draft => {
    draft.materials.items.push({
      ...materialFromGuess(
        { group: 'chem', type: 'Drug or inhibitor', name, values: {}, why: '', source: 'list' },
        EMPTY_LAB_MEMORY
      ),
      id: 'drug',
    });
  });

describe('remembering a rename when the name box closes', () => {
  it('does not take the name in another version of the file for a rename', () => {
    useMaterialMemoryStore.setState({ memory: EMPTY_LAB_MEMORY });
    const { openProtocol } = useWorkbenchStore.getState();
    openProtocol(protocolNaming('Drug A'), 'v1.json');
    const { unmount } = render(
      <WorkbenchMaterialNameEditor
        itemId="drug"
        name="Drug A"
        kitPrefix=""
        isNameTaken={false}
        onRename={() => undefined}
      />
    );
    openProtocol(protocolNaming('Drug B'), 'v2.json');
    unmount();
    expect(useMaterialMemoryStore.getState().memory.names).toEqual({});
  });
});

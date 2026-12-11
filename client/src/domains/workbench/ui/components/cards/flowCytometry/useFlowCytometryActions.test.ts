import { act, renderHook } from '@testing-library/react';
import { produce } from 'immer';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { materialFromGuess } from '../../../../utils/materials/materialItems';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/materialMemory';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { useFlowCytometryActions } from './useFlowCytometryActions';

const cd3 = materialFromGuess(
  { group: 'ab', type: 'Antibody', name: 'CD3 BV421', values: {}, why: '', source: 'list' },
  EMPTY_LAB_MEMORY
);

function openPanel() {
  const protocol = produce(blankProtocol(), draft => {
    draft.materials.items.push(cd3);
    draft.flowCytometryPanels.push({
      id: 'panel',
      title: 'Flow cytometry',
      markers: [{ id: 'cd3', materialId: cd3.id, detectorId: 'VL1', staining: 'Surface' }],
      stains: [],
    });
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'panel.json');
}

const panelMarkers = () => useWorkbenchStore.getState().protocol.flowCytometryPanels[0].markers;

describe('adding a marker by typing its name', () => {
  it('does not add an antibody that is already on the panel a second time', () => {
    openPanel();
    const { result } = renderHook(() => useFlowCytometryActions('panel'));
    act(() => result.current.createMarker('CD3 BV421', 'BL1'));
    expect(panelMarkers()).toEqual([
      { id: 'cd3', materialId: cd3.id, detectorId: 'VL1', staining: 'Surface' },
    ]);
    expect(useWorkbenchStore.getState().protocol.materials.items).toHaveLength(1);
  });

  it('names an antibody that is already on the panel while its name is typed', () => {
    openPanel();
    const { result } = renderHook(() => useFlowCytometryActions('panel'));
    expect(result.current.markerOnPanel('CD3 BV421')).toBe('CD3 BV421');
    expect(result.current.markerOnPanel('CD4 FITC')).toBeUndefined();
  });
});

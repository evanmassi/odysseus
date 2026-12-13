import { act, renderHook } from '@testing-library/react';
import { produce } from 'immer';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { LISTED_ONLY } from '../../../../utils/materials/fixtures/listedNames';
import { materialFromGuess } from '../../../../utils/materials/materialItems';
import { EMPTY_LAB_MEMORY, materialKnowledge } from '../../../../utils/materials/materialMemory';
import { groupMatchesByKey } from '../../../../utils/materials/referenceGuess';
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
      stains: [{ id: 'full', name: 'Full stain', markerIds: ['cd3'], plus: [] }],
    });
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'panel.json');
}

const firstPage = () => useWorkbenchStore.getState().protocol.pages[0].id;

const panelMarkers = () => useWorkbenchStore.getState().protocol.flowCytometryPanels[0].markers;

describe('adding a marker by typing its name', () => {
  it('does not add an antibody that is already on the panel a second time', () => {
    openPanel();
    const { result } = renderHook(() => useFlowCytometryActions('panel', firstPage()));
    const known = materialKnowledge(EMPTY_LAB_MEMORY, useWorkbenchStore.getState().protocol);
    act(() => result.current.createMarker('CD3 BV421', 'BL1', known));
    expect(panelMarkers()).toEqual([
      { id: 'cd3', materialId: cd3.id, detectorId: 'VL1', staining: 'Surface' },
    ]);
    expect(useWorkbenchStore.getState().protocol.materials.items).toHaveLength(1);
  });

  it('names an antibody that is already on the panel while its name is typed', () => {
    openPanel();
    const { result } = renderHook(() => useFlowCytometryActions('panel', firstPage()));
    expect(result.current.markerOnPanel('CD3 BV421')).toBe('CD3 BV421');
    expect(result.current.markerOnPanel('CD4 FITC')).toBeUndefined();
  });
});

describe('typing a name that is set aside into the panel', () => {
  const openSetAside = () => {
    openPanel();
    useWorkbenchStore.getState().updateProtocol(draft => {
      for (const item of draft.materials.items) item.isSetAside = true;
    });
  };
  const listed = () =>
    useWorkbenchStore.getState().protocol.materials.items.map(item => [item.id, item.isSetAside]);

  it('brings back an antibody still on the panel without adding a second row', () => {
    openSetAside();
    const { result } = renderHook(() => useFlowCytometryActions('panel', firstPage()));
    const known = materialKnowledge(EMPTY_LAB_MEMORY, useWorkbenchStore.getState().protocol);
    act(() => result.current.createMarker('CD3 BV421', 'BL1', known));
    expect(listed()).toEqual([[cd3.id, false]]);
    expect(panelMarkers().map(row => row.id)).toEqual(['cd3']);
  });

  it('brings back a reagent still in the stain without listing it there twice', () => {
    openSetAside();
    const { result } = renderHook(() => useFlowCytometryActions('panel', firstPage()));
    act(() => result.current.addPlus('full', cd3.id, 'Surface'));
    const known = materialKnowledge(EMPTY_LAB_MEMORY, useWorkbenchStore.getState().protocol);
    act(() => result.current.createPlus('full', 'CD3 BV421', 'Surface', known));
    expect(listed()).toEqual([[cd3.id, false]]);
    const [panel] = useWorkbenchStore.getState().protocol.flowCytometryPanels;
    expect(panel.stains[0].plus.map(entry => entry.materialId)).toEqual([cd3.id]);
  });
});

describe('typing a new material into the panel', () => {
  const QX_700 = { name: 'Qx 700', lasers: [640], peak: 700 };
  const memory = { ...EMPTY_LAB_MEMORY, fluors: { qx700: QX_700 } };
  const knownOnScreen = () => ({
    ...materialKnowledge(memory, useWorkbenchStore.getState().protocol),
    referenceMatches: groupMatchesByKey(LISTED_ONLY),
  });
  const materialNamed = (name: string) =>
    useWorkbenchStore.getState().protocol.materials.items.find(item => item.name === name);

  beforeEach(() => {
    useMaterialMemoryStore.setState({ memory });
  });

  it('files a name only the lists know the way they answered while it was typed', () => {
    openPanel();
    const { result } = renderHook(() => useFlowCytometryActions('panel', firstPage()));
    act(() => result.current.createPanelBuffer('Ectoine', knownOnScreen()));
    expect(materialNamed('Ectoine')).toMatchObject({ group: 'chem', type: 'Chemical' });
  });

  it('brings a fluor of your own into the file with a new stain reagent', () => {
    openPanel();
    const { result } = renderHook(() => useFlowCytometryActions('panel', firstPage()));
    act(() => result.current.createPlus('full', 'Streptavidin Qx 700', 'Surface', knownOnScreen()));
    expect(materialNamed('Streptavidin Qx 700')?.values['conjugate']).toBe('Qx 700');
    expect(useWorkbenchStore.getState().protocol.fluors).toEqual([QX_700]);
  });
});

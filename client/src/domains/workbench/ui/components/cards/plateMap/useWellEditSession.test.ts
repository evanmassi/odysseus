import { normalizePlateMap } from '@odysseus/shared-schemas';
import { act, renderHook } from '@testing-library/react';
import { produce } from 'immer';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { listedMaterials } from '../../../../utils/materials/materialLookup';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { setWellsText } from '../../../../utils/plateMap/wellEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { useWellEditSession } from './useWellEditSession';

import type { MaterialItem, PlateMap, SampleEntry } from '@odysseus/shared-schemas';

const drugA: MaterialItem = {
  id: 'drugA',
  group: 'bio',
  type: 'Microbial strain',
  name: 'Drug A',
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
};

const holding = (valueId: string): Record<string, SampleEntry> => ({ line: { valueId } });

function openPlate(samples: PlateMap['samples']) {
  const protocol = produce(blankProtocol(), draft => {
    draft.materials.items.push(drugA);
    draft.plateMaps.push({
      ...newPlateMap(),
      id: 'map',
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [
        {
          id: 'line',
          name: '',
          role: 'auto',
          values: [
            { id: 'drug', text: 'Drug A' },
            { id: 'vehicle', text: 'Vehicle' },
          ],
        },
      ],
      samples,
    });
    normalizePlateMap(draft.plateMaps[0]);
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'plate.json');
}

const editPlate = (change: (plateMap: PlateMap) => void) =>
  act(() =>
    useWorkbenchStore.getState().updateProtocol(draft => {
      const plateMap = draft.plateMaps[0];
      change(plateMap);
      normalizePlateMap(plateMap);
    })
  );

const drugAName = () =>
  listedMaterials(useWorkbenchStore.getState().protocol).find(item => item.id === 'drugA')?.name;

const wells = (...keys: string[]): ReadonlySet<string> => new Set(keys.map(key => `p:${key}`));

const renderSession = (selected: ReadonlySet<string>) =>
  renderHook(({ keys, isEditorOpen }) => useWellEditSession('map', keys, isEditorOpen), {
    initialProps: { keys: selected, isEditorOpen: false },
  });

describe('following a rename made in the well editor', () => {
  it('keeps the material’s name when a paste replaces its only well with the editor closed', () => {
    openPlate({ 'p:A1': holding('drug'), 'p:B1': holding('vehicle') });
    const { rerender } = renderSession(wells('A1'));
    editPlate(plateMap => {
      plateMap.samples['p:A1'] = holding('vehicle');
    });
    rerender({ keys: wells('A1'), isEditorOpen: false });
    expect(drugAName()).toBe('Drug A');
  });

  it('keeps the material’s name when Ctrl+Z takes its only well back with the editor closed', () => {
    openPlate({ 'p:A1': holding('vehicle'), 'p:B1': holding('vehicle') });
    editPlate(plateMap => setWellsText(plateMap, ['p:A1'], 'line', 'Drug A'));
    const { rerender } = renderSession(wells('A1'));
    act(() => useWorkbenchStore.getState().undo());
    rerender({ keys: wells('B1'), isEditorOpen: false });
    expect(drugAName()).toBe('Drug A');
  });

  it('renames the material when its only well is renamed in the open editor', () => {
    openPlate({ 'p:A1': holding('drug'), 'p:B1': holding('vehicle') });
    const selected = wells('A1');
    const { rerender } = renderSession(selected);
    rerender({ keys: selected, isEditorOpen: true });
    editPlate(plateMap => setWellsText(plateMap, ['p:A1'], 'line', 'Drug B'));
    rerender({ keys: selected, isEditorOpen: false });
    expect(drugAName()).toBe('Drug B');
  });

  it('renames nothing in another version of the file opened over the open editor', () => {
    openPlate({ 'p:A1': holding('drug'), 'p:B1': holding('vehicle') });
    const selected = wells('A1');
    const { rerender, unmount } = renderSession(selected);
    rerender({ keys: selected, isEditorOpen: true });
    openPlate({ 'p:A1': holding('vehicle'), 'p:B1': holding('vehicle') });
    unmount();
    expect(drugAName()).toBe('Drug A');
  });

  it('counts the letter that opened the editor as the start of a rename', () => {
    openPlate({ 'p:A1': holding('drug'), 'p:B1': holding('vehicle') });
    const selected = wells('A1');
    const { result, rerender } = renderSession(selected);
    act(() => result.current.startBeforeTyping());
    editPlate(plateMap => setWellsText(plateMap, ['p:A1'], 'line', 'D'));
    rerender({ keys: selected, isEditorOpen: true });
    editPlate(plateMap => setWellsText(plateMap, ['p:A1'], 'line', 'Drug B'));
    rerender({ keys: selected, isEditorOpen: false });
    expect(drugAName()).toBe('Drug B');
  });
});

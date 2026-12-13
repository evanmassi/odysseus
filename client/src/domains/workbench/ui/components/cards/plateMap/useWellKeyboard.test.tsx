import { normalizePlateMap } from '@odysseus/shared-schemas';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { produce } from 'immer';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { BUILT_IN_CYTOMETERS } from '../../../../utils/flowCytometry/cytometerCatalog';
import { newPlateMap } from '../../../../utils/plateMap/plateMapEdits';
import { plateMapTabs, sheetOf } from '../../../../utils/plateMap/plateMapTabs';
import { removeSeriesEverywhere } from '../../../../utils/plateMap/seriesEdits';
import { unpaintStains } from '../../../../utils/plateMap/stainSide';
import { wellRows } from '../../../../utils/plateMap/wellEdits';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { useWellKeyboard } from './useWellKeyboard';

import type { Confirmation } from './useConfirmation';
import type { WellSelection } from './useWellSelection';
import type { ShownPlateMap } from '../../../../utils/plateMap/shownPlateMap';
import type { PlateFormat, PlateMap } from '@odysseus/shared-schemas';

type Side = ShownPlateMap['side'];

const shownOf = (plateMap: PlateMap, side: Side = 'assay'): ShownPlateMap => ({
  ...plateMap,
  side,
  activeTabId: '',
  showsReplicatesAsOne: false,
});

const plateCard = (labware: PlateFormat, samples: PlateMap['samples'] = {}): ShownPlateMap =>
  shownOf({
    ...newPlateMap(),
    id: 'map',
    plates: [{ id: 'p', labware, name: '' }],
    lines: [{ id: 'line', name: '', role: 'auto', values: [{ id: 'aspirin', text: 'Aspirin' }] }],
    samples,
  });

const selectionOf = (...wells: string[]) =>
  ({
    keys: new Set(wells.map(well => `p:${well}`)),
    move: vi.fn(),
    clear: vi.fn(),
    selectKeys: vi.fn(),
  }) as unknown as WellSelection;

function useKeyboardOn(card: ShownPlateMap, selection: WellSelection, isStainSide = false) {
  const [tab] = plateMapTabs(card);
  return useWellKeyboard(
    card,
    tab,
    sheetOf(card, tab),
    selection,
    request => request.onConfirm(),
    () => undefined,
    () => undefined,
    isStainSide
  );
}

const storedPlate = () => useWorkbenchStore.getState().protocol.plateMaps[0];

function openPlate(plateMap: Partial<PlateMap>) {
  const protocol = produce(blankProtocol(), draft => {
    draft.flowCytometryPanels.push({
      id: 'panel',
      title: 'Flow cytometry',
      cytometer: BUILT_IN_CYTOMETERS[0],
      markers: [],
      stains: [{ id: 'full', name: 'Full', markerIds: [], plus: [] }],
    });
    draft.plateMaps.push({
      ...newPlateMap(),
      id: 'map',
      plates: [{ id: 'p', labware: '96', name: '' }],
      ...plateMap,
    });
    normalizePlateMap(draft.plateMaps[0]);
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'plate.json');
}

const editPlate = (change: (plateMap: PlateMap) => void) =>
  act(() =>
    useWorkbenchStore.getState().updateProtocol(draft => {
      change(draft.plateMaps[0]);
      normalizePlateMap(draft.plateMaps[0]);
    })
  );

function copyThenPaste(from: string, to: string, change: () => void, side: Side = 'assay') {
  const isStainSide = side === 'stain';
  const { result, rerender } = renderHook(
    ({ selection }) => useKeyboardOn(shownOf(storedPlate(), side), selection, isStainSide),
    { initialProps: { selection: selectionOf(from) } }
  );
  act(() => result.current.copySelected());
  change();
  rerender({ selection: selectionOf(to) });
  act(() => {
    result.current.paste();
  });
}

describe('pasting wells', () => {
  it('pastes what was copied even after the copied line left the plate', () => {
    openPlate({
      lines: [{ id: 'drug', name: '', role: 'auto', values: [{ id: 'x', text: 'Drug X' }] }],
      samples: { 'p:A1': { drug: { valueId: 'x', amount: '5' } } },
    });
    copyThenPaste('A1', 'B1', () =>
      editPlate(plateMap => {
        delete plateMap.samples['p:A1'];
      })
    );
    expect(wellRows(storedPlate(), ['p:B1'])).toMatchObject([{ text: 'Drug X', amount: '5' }]);
  });

  it('pastes what was copied even after the copied value left its line', () => {
    openPlate({
      lines: [
        {
          id: 'drug',
          name: '',
          role: 'auto',
          values: [
            { id: 'x', text: 'Drug X' },
            { id: 'y', text: 'Drug Y' },
          ],
        },
      ],
      samples: { 'p:A1': { drug: { valueId: 'x' } }, 'p:A2': { drug: { valueId: 'y' } } },
    });
    copyThenPaste('A1', 'B1', () =>
      editPlate(plateMap => {
        delete plateMap.samples['p:A1'];
      })
    );
    expect(wellRows(storedPlate(), ['p:B1'])).toMatchObject([{ text: 'Drug X' }]);
  });

  it('pastes no series once the copied series was removed', () => {
    openPlate({
      lines: [{ id: 'drug', name: '', role: 'auto', values: [{ id: 'x', text: 'Drug X' }] }],
      samples: {
        'p:A1': { drug: { valueId: 'x', seriesId: 's', seriesPoint: 0 } },
        'p:A2': { drug: { valueId: 'x' } },
      },
    });
    act(() =>
      useWorkbenchStore.getState().updateProtocol(draft => {
        draft.series['s'] = { top: '10', unit: 'µM', dilutionFactor: '3' };
      })
    );
    copyThenPaste('A1', 'B1', () =>
      act(() =>
        useWorkbenchStore.getState().updateProtocol(draft => removeSeriesEverywhere(draft, ['s']))
      )
    );
    expect(storedPlate().samples['p:B1']).toEqual({ drug: { valueId: 'x' } });
  });

  it('pastes no stain once the copied stain was removed from its panel', () => {
    openPlate({
      lines: [{ id: 'drug', name: '', role: 'auto', values: [{ id: 'x', text: 'Drug X' }] }],
      samples: { 'p:A1': { drug: { valueId: 'x' } }, 'p:B1': { drug: { valueId: 'x' } } },
      stain: { 'p:A1': 'full' },
    });
    copyThenPaste(
      'A1',
      'B1',
      () =>
        act(() =>
          useWorkbenchStore.getState().updateProtocol(draft => {
            draft.flowCytometryPanels[0].stains = [];
            unpaintStains(draft.plateMaps, new Set(['full']));
          })
        ),
      'stain'
    );
    expect(storedPlate().stain).toEqual({});
  });

  it('replaces a filled well’s stain and Stain-side spot along with its contents', () => {
    openPlate({
      lines: [
        {
          id: 'drug',
          name: '',
          role: 'auto',
          values: [
            { id: 'x', text: 'Drug X' },
            { id: 'y', text: 'Drug Y' },
          ],
        },
      ],
      samples: { 'p:A1': { drug: { valueId: 'x' } }, 'p:B1': { drug: { valueId: 'y' } } },
      stain: { 'p:A1': 'fmo', 'p:C1': 'full' },
      stainedIn: { 'p:B1': 'p:C1' },
    });
    copyThenPaste('A1', 'B1', () => undefined);
    expect(wellRows(storedPlate(), ['p:B1'])).toMatchObject([{ text: 'Drug X' }]);
    expect(storedPlate().stain).toEqual({ 'p:A1': 'fmo' });
    expect(storedPlate().stainedIn).toEqual({});
  });
});

describe('clearing wells', () => {
  it('takes each cleared well’s stain, wherever it was stained', () => {
    openPlate({
      lines: [{ id: 'drug', name: '', role: 'auto', values: [{ id: 'x', text: 'Drug X' }] }],
      samples: { 'p:A1': { drug: { valueId: 'x' } }, 'p:B1': { drug: { valueId: 'x' } } },
      stain: { 'p:A1': 'fmo', 'p:C1': 'full' },
      stainedIn: { 'p:B1': 'p:C1' },
    });
    const { result } = renderHook(() =>
      useKeyboardOn(shownOf(storedPlate()), selectionOf('A1', 'B1'))
    );
    act(() => result.current.clearSelected());
    expect(storedPlate().samples).toEqual({});
    expect(storedPlate().stain).toEqual({});
    expect(storedPlate().stainedIn).toEqual({});
  });

  it('keeps the stain of a pooled well that is cut and pasted elsewhere', () => {
    openPlate({
      lines: [{ id: 'drug', name: '', role: 'auto', values: [{ id: 'x', text: 'Drug X' }] }],
      samples: { 'p:A1': { drug: { valueId: 'x' } }, 'p:A2': { drug: { valueId: 'x' } } },
      stain: { 'p:A1': 'full' },
      stainedIn: { 'p:A2': 'p:A1' },
    });
    const { result, rerender } = renderHook(
      ({ selection }) => useKeyboardOn(shownOf(storedPlate()), selection),
      { initialProps: { selection: selectionOf('A2') } }
    );
    act(() => result.current.cutSelected());
    rerender({ selection: selectionOf('C5') });
    act(() => {
      result.current.paste();
    });
    expect(storedPlate().stain).toEqual({ 'p:A1': 'full' });
    expect(storedPlate().stainedIn).toEqual({ 'p:C5': 'p:A1' });
  });
});

describe('cut wells after the labware shrinks', () => {
  it('keeps only the cut marks still on the plate', () => {
    const selection = selectionOf('A1', 'H10', 'H11', 'H12');
    const { result, rerender } = renderHook(({ card }) => useKeyboardOn(card, selection), {
      initialProps: { card: plateCard('96') },
    });
    act(() => result.current.cutSelected());
    expect(result.current.cutKeys.size).toBe(4);
    rerender({ card: plateCard('48') });
    expect([...result.current.cutKeys]).toEqual(['p:A1']);
  });
});

interface PlateGridProps {
  card: ShownPlateMap;
  selection: WellSelection;
  ask: (request: Confirmation) => void;
  onOpenEditor: (seedText?: string) => void;
}

function PlateGrid({ card, selection, ask, onOpenEditor }: PlateGridProps) {
  const [tab] = plateMapTabs(card);
  const { onKeyDown, copiedKeys } = useWellKeyboard(
    card,
    tab,
    sheetOf(card, tab),
    selection,
    ask,
    onOpenEditor,
    () => undefined,
    false
  );
  return (
    <div role="grid" tabIndex={0} onKeyDown={onKeyDown}>
      <button type="button">Select column 1</button>
      <output>{copiedKeys.size} copied</output>
    </div>
  );
}

function renderGrid() {
  const selection = selectionOf('A1');
  const ask = vi.fn();
  const onOpenEditor = vi.fn();
  render(
    <PlateGrid
      card={plateCard('96', { 'p:A1': { line: { valueId: 'aspirin' } } })}
      selection={selection}
      ask={ask}
      onOpenEditor={onOpenEditor}
    />
  );
  return {
    selection,
    ask,
    onOpenEditor,
    grid: screen.getByRole('grid'),
    header: screen.getByRole('button', { name: 'Select column 1' }),
  };
}

describe('keys on the plate grid’s header buttons', () => {
  it('leaves Space and letters to the button instead of typing into the selected wells', () => {
    const { header, onOpenEditor } = renderGrid();
    fireEvent.keyDown(header, { key: ' ' });
    fireEvent.keyDown(header, { key: 'k' });
    expect(onOpenEditor).not.toHaveBeenCalled();
  });

  it('lets Enter press the button instead of opening the well editor', () => {
    const { header, onOpenEditor } = renderGrid();
    expect(fireEvent.keyDown(header, { key: 'Enter' })).toBe(true);
    expect(onOpenEditor).not.toHaveBeenCalled();
  });

  it('still moves, copies, clears and lets go of the selection', () => {
    const { header, selection, ask } = renderGrid();
    fireEvent.keyDown(header, { key: 'ArrowDown' });
    expect(selection.move).toHaveBeenCalledWith(1, 0, false);
    fireEvent.keyDown(header, { key: 'c', ctrlKey: true });
    expect(screen.getByText('1 copied')).toBeInTheDocument();
    fireEvent.keyDown(header, { key: 'Delete' });
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Clear wells' }));
    fireEvent.keyDown(header, { key: 'Escape' });
    expect(selection.clear).toHaveBeenCalled();
  });

  it('types into the selected wells and opens the editor when the grid itself has focus', () => {
    const { grid, onOpenEditor } = renderGrid();
    fireEvent.keyDown(grid, { key: 'k' });
    expect(onOpenEditor).toHaveBeenLastCalledWith('k');
    fireEvent.keyDown(grid, { key: 'Enter' });
    expect(onOpenEditor).toHaveBeenLastCalledWith();
  });
});

import { act, renderHook } from '@testing-library/react';

import { shownPlateMapWith } from '../../../../utils/plateMap/fixtures/plateMaps';
import { sheetOf, plateMapTabs } from '../../../../utils/plateMap/plateMapTabs';

import { useWellSelection } from './useWellSelection';

const card = shownPlateMapWith({
  plates: [{ id: 'p', labware: '96', name: '' }],
});
const sheet = sheetOf(card, plateMapTabs(card)[0]);
const position = (key: string) => sheet.positions.find(candidate => candidate.key === `p:${key}`)!;
const plain = { isExtending: false, isToggling: false };
const ctrl = { isExtending: false, isToggling: true };
const shift = { isExtending: true, isToggling: false };
const shiftCtrl = { isExtending: true, isToggling: true };
const sameKeys = (keys: Iterable<string>) => new Set([...keys].map(key => `p:${key}`));
const releasePointer = () =>
  act(() => {
    window.dispatchEvent(new Event('pointerup'));
  });

function renderSelection() {
  return renderHook(() => useWellSelection(sheet, 'p', () => undefined));
}

describe('selecting wells', () => {
  afterEach(() => vi.useRealTimers());

  it('picks one well on a click and a rectangle of wells on a drag', () => {
    const { result } = renderSelection();
    act(() => result.current.press(position('A1'), plain));
    expect(result.current.keys).toEqual(sameKeys(['A1']));
    act(() => result.current.dragOver(position('B2')));
    expect(result.current.keys).toEqual(sameKeys(['A1', 'A2', 'B1', 'B2']));
  });

  it('adds a dragged rectangle to the selection with Ctrl', () => {
    const { result } = renderSelection();
    act(() => result.current.press(position('A1'), plain));
    releasePointer();
    act(() => result.current.press(position('C1'), ctrl));
    act(() => result.current.dragOver(position('C2')));
    expect(result.current.keys).toEqual(sameKeys(['A1', 'C1', 'C2']));
  });

  it('keeps showing a selection on a click inside it until the double-click wait is over', () => {
    vi.useFakeTimers();
    const { result } = renderSelection();
    act(() => result.current.selectRow(0, plain));
    act(() => result.current.press(position('A3'), plain));
    expect(result.current.shownKeys.size).toBe(12);
    act(() => {
      vi.runAllTimers();
    });
    expect(result.current.shownKeys).toEqual(sameKeys(['A3']));
  });

  it('holds only the clicked well during that wait, so what is typed goes nowhere else', () => {
    vi.useFakeTimers();
    const { result } = renderSelection();
    act(() => result.current.selectRow(0, plain));
    act(() => result.current.press(position('A3'), plain));
    expect(result.current.keys).toEqual(sameKeys(['A3']));
  });

  it('holds the whole selection again on a double-click inside it', () => {
    vi.useFakeTimers();
    const { result } = renderSelection();
    act(() => result.current.selectRow(0, plain));
    act(() => result.current.press(position('A3'), plain));
    releasePointer();
    act(() => result.current.press(position('A3'), plain));
    releasePointer();
    act(() => result.current.openAt(position('A3')));
    act(() => {
      vi.runAllTimers();
    });
    expect(result.current.keys.size).toBe(12);
    expect(result.current.shownKeys.size).toBe(12);
  });

  it('extends from the anchor with Shift and adds the range with Shift and Ctrl', () => {
    const { result } = renderSelection();
    act(() => result.current.press(position('A1'), plain));
    releasePointer();
    act(() => result.current.press(position('A3'), shift));
    expect(result.current.keys).toEqual(sameKeys(['A1', 'A2', 'A3']));
    act(() => result.current.press(position('C1'), ctrl));
    releasePointer();
    act(() => result.current.press(position('C2'), shiftCtrl));
    expect(result.current.keys).toEqual(sameKeys(['A1', 'A2', 'A3', 'C1', 'C2']));
  });

  it('adds, removes and extends whole rows from the row letters', () => {
    const { result } = renderSelection();
    act(() => result.current.selectRow(0, plain));
    act(() => result.current.selectRow(2, ctrl));
    expect(result.current.keys.size).toBe(24);
    act(() => result.current.selectRow(2, ctrl));
    expect(result.current.keys.size).toBe(12);
    act(() => result.current.selectRow(1, plain));
    act(() => result.current.selectRow(3, shift));
    expect(result.current.keys.size).toBe(36);
  });

  it('lets go of selected wells that are no longer on the plate after it shrinks', () => {
    const smaller = shownPlateMapWith({ ...card, plates: [{ id: 'p', labware: '48', name: '' }] });
    const { result, rerender } = renderHook(
      ({ shown }) => useWellSelection(shown, 'p', () => undefined),
      { initialProps: { shown: sheet } }
    );
    act(() => result.current.press(position('H10'), plain));
    act(() => result.current.dragOver(position('H12')));
    releasePointer();
    act(() => result.current.press(position('A1'), ctrl));
    releasePointer();
    expect(result.current.keys).toEqual(sameKeys(['A1', 'H10', 'H11', 'H12']));
    rerender({ shown: sheetOf(smaller, plateMapTabs(smaller)[0]) });
    expect(result.current.keys).toEqual(sameKeys(['A1']));
  });
});

const labwareCard = shownPlateMapWith({
  ...card,
  plates: [],
  otherLabware: [
    { id: 'tubes', labware: 'tube15', count: 3 },
    { id: 'flask', labware: 'T75', count: 1 },
    { id: 'dishes', labware: 'dish10', count: 2 },
  ],
});
const labwareSheet = sheetOf(labwareCard, plateMapTabs(labwareCard)[0]);

const ARROWS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] } as const;

function renderMoves(shown = sheet) {
  const { result } = renderHook(() => useWellSelection(shown, 'p', () => undefined));
  const move = (arrow: keyof typeof ARROWS, isExtending = false) => {
    const [rowStep, colStep] = ARROWS[arrow];
    act(() => result.current.move(rowStep, colStep, isExtending));
    return [...result.current.keys];
  };
  return { result, move };
}

describe('moving with the arrow keys', () => {
  it.each(['up', 'down', 'left', 'right'] as const)(
    'selects A1 on the first %s arrow with nothing selected',
    arrow => {
      const { move } = renderMoves();
      expect(move(arrow)).toEqual(['p:A1']);
      expect(move('down')).toEqual(['p:B1']);
    }
  );

  it('starts at A1 again once the last selected well is let go of', () => {
    const { result, move } = renderMoves();
    act(() => result.current.press(position('D5'), plain));
    releasePointer();
    act(() => result.current.press(position('D5'), ctrl));
    expect(move('right')).toEqual(['p:A1']);
  });

  it('moves and extends from wells selected by a paste', () => {
    const { result, move } = renderMoves();
    act(() => result.current.selectKeys(['p:D5']));
    expect(move('down', true)).toEqual(['p:D5', 'p:E5']);
    act(() => result.current.selectKeys(['p:D5']));
    expect(move('right')).toEqual(['p:D6']);
  });

  it('steps along labware in the order it is drawn, across its kinds', () => {
    const { move } = renderMoves(labwareSheet);
    expect(move('right')).toEqual(['tubes#0:1']);
    expect(move('right')).toEqual(['tubes#1:1']);
    expect(move('right')).toEqual(['tubes#2:1']);
    expect(move('right')).toEqual(['flask#0:1']);
    expect(move('right')).toEqual(['dishes#0:1']);
    expect(move('left')).toEqual(['flask#0:1']);
    expect(move('left')).toEqual(['tubes#2:1']);
  });

  it('goes to the nearest labware of the kind above or below', () => {
    const { move } = renderMoves(labwareSheet);
    move('right');
    move('right');
    move('right');
    expect(move('down')).toEqual(['flask#0:1']);
    expect(move('down')).toEqual(['dishes#0:1']);
    expect(move('right')).toEqual(['dishes#1:1']);
    expect(move('right')).toEqual(['dishes#1:1']);
    expect(move('up')).toEqual(['flask#0:1']);
  });

  it('extends along one kind of labware with Shift without letting go of any', () => {
    const { move } = renderMoves(labwareSheet);
    move('right');
    move('right');
    expect(move('right', true)).toEqual(['tubes#1:1', 'tubes#2:1']);
    expect(move('right', true)).toEqual(['tubes#1:1', 'tubes#2:1']);
  });
});

import { act, fireEvent, render, screen } from '@testing-library/react';

import { RestingTooltipProvider, Tooltip } from '@shared/ui';

import { useCellKeyboard } from './useCellKeyboard';

interface ShownCell {
  name: string;
  from: number;
  to: number;
  isReadOnly?: boolean;
}

const cell = (name: string, from: number, to: number, isReadOnly = false): ShownCell => ({
  name,
  from,
  to,
  isReadOnly,
});

function Rows({ rows }: { rows: ShownCell[][] }) {
  return (
    <>
      {rows.map(row => (
        <tr key={row[0].name}>
          {row.map(({ name, from, to, isReadOnly }) => (
            <td key={name} data-cell data-testid={name} data-from={from} data-to={to}>
              <Tooltip content={`About ${name}`}>
                <button
                  type="button"
                  data-focus-name
                  disabled={isReadOnly}
                  data-from={from}
                  data-to={to}
                >
                  {name}
                </button>
              </Tooltip>
            </td>
          ))}
          <td>
            <button type="button">Remove {row[0].name}</button>
          </td>
        </tr>
      ))}
    </>
  );
}

const first = [
  [cell('a1', 0, 100), cell('a2', 100, 200), cell('a3', 200, 300)],
  [cell('b1', 0, 100), cell('b2', 100, 200, true), cell('b3', 200, 300)],
];
const parts = [
  [cell('p1', 20, 120), cell('p2', 120, 220)],
  [cell('q1', 20, 120), cell('q2', 120, 220)],
];
const last = [[cell('c1', 0, 100), cell('c2', 100, 200), cell('c3', 200, 300)]];
const wide = [[cell('w1', 0, 190), cell('w2', 190, 260), cell('w3', 260, 400)]];

function Card() {
  const { onKeyDown } = useCellKeyboard();
  return (
    <div role="presentation" onKeyDown={onKeyDown}>
      <table>
        <tbody>
          <Rows rows={first} />
          <tr>
            <td>
              <input aria-label="Always open" />
              <table>
                <tbody>
                  <Rows rows={parts} />
                </tbody>
              </table>
            </td>
          </tr>
          <Rows rows={last} />
        </tbody>
      </table>
      <table>
        <tbody>
          <Rows rows={wide} />
        </tbody>
      </table>
    </div>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

const press = (key: string, modifiers: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ...modifiers });

const walk = (...keys: string[]) =>
  keys.map(key => {
    press(`Arrow${key}`);
    const focused = document.activeElement;
    return focused?.textContent;
  });

describe('arrows between closed cells', () => {
  const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect');

  beforeEach(() => {
    rect.mockImplementation(function (this: Element) {
      const [left, right] = ['from', 'to'].map(side => Number(this.getAttribute(`data-${side}`)));
      return new DOMRect(left, 0, right - left, 20);
    });
    vi.mocked(Element.prototype.scrollIntoView).mockClear();
    render(
      <RestingTooltipProvider>
        <Card />
      </RestingTooltipProvider>
    );
    act(() => button('a1').focus());
  });
  afterAll(() => rect.mockRestore());

  it('go along the row and stop at its ends', () => {
    expect(walk('Left', 'Right', 'Right', 'Right', 'Left')).toEqual(['a1', 'a2', 'a3', 'a3', 'a2']);
  });

  it('keep the column and stop at the top', () => {
    expect(walk('Right', 'Up', 'Right', 'Down', 'Up', 'Up')).toEqual([
      'a2',
      'a2',
      'a3',
      'b3',
      'a3',
      'a3',
    ]);
  });

  it('reach a read-only cell and carry on from it', () => {
    expect(walk('Right', 'Down')).toEqual(['a2', 'b2']);
    expect(screen.getByTestId('b2')).toHaveFocus();
    expect(walk('Right', 'Left', 'Up')).toEqual(['b3', 'b2', 'a2']);
  });

  it('come back to the column they started in after the rows in between', () => {
    expect(walk('Right', 'Right', 'Down', 'Down', 'Down', 'Down')).toEqual([
      'a2',
      'a3',
      'b3',
      'p2',
      'q2',
      'c3',
    ]);
    expect(walk('Up', 'Left', 'Down')).toEqual(['q2', 'q1', 'c1']);
  });

  it('cross to the next table at the column straight below, and stop at the bottom', () => {
    act(() => button('c2').focus());
    expect(walk('Down', 'Down', 'Up')).toEqual(['w1', 'w1', 'c2']);
    expect(walk('Right', 'Down')).toEqual(['c3', 'w2']);
  });

  it('never scroll the page themselves, but show the cell they land on', () => {
    expect(press('ArrowUp')).toBe(false);
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(press('ArrowDown')).toBe(false);
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.instances).toEqual([
      screen.getByTestId('b1'),
    ]);
  });

  it('leave the hover text closed', () => {
    walk('Right', 'Down');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it.each([{ ctrlKey: true }, { altKey: true }, { shiftKey: true }, { metaKey: true }])(
    'leave %o to the browser',
    modifiers => {
      expect(press('ArrowDown', modifiers)).toBe(true);
      expect(button('a1')).toHaveFocus();
    }
  );

  it('do nothing in an open box or on a row’s buttons', () => {
    for (const elsewhere of [screen.getByRole('textbox'), button('Remove a1')]) {
      act(() => elsewhere.focus());
      expect(press('ArrowDown')).toBe(true);
      expect(elsewhere).toHaveFocus();
    }
  });
});

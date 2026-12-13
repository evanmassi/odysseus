import { scrollToCell } from './scrollToCell';

const PINNED = 100;
const VIEW = { left: 0, right: 400 };

function showRow(cellLeft: number, cellWidth: number, view = VIEW) {
  document.body.innerHTML = `
    <div id="scroller" style="overflow-x: auto"><table><tbody><tr>
      <td style="position: sticky"></td><td id="cell"></td><td style="position: sticky"></td>
    </tr></tbody></table></div>`;
  const scroller = document.getElementById('scroller') as HTMLElement;
  const [name, cell, actions] = document.querySelectorAll('td');
  Object.defineProperty(scroller, 'scrollWidth', { value: 2000 });
  Object.defineProperty(scroller, 'clientWidth', { value: view.right - view.left });
  scroller.scrollLeft = 500;
  const at = (left: number, right: number) => () => new DOMRect(left, 0, right - left, 20);
  name.getBoundingClientRect = at(view.left, view.left + PINNED);
  cell.getBoundingClientRect = at(cellLeft, cellLeft + cellWidth);
  actions.getBoundingClientRect = at(view.right - PINNED, view.right);
  return { scroller, name, cell };
}

describe('showing a cell in a table that scrolls sideways', () => {
  it.each([
    ['leaves one that shows alone', 150, 80, 500],
    ['brings one out from under the name column', 30, 80, 430],
    ['brings one out from under the row’s buttons', 260, 80, 540],
    ['keeps the start of one too wide to fit beside the name', 120, 400, 520],
  ])('%s', (_, left, width, scrolledTo) => {
    const { scroller, cell } = showRow(left, width);
    scrollToCell(cell);
    expect(scroller.scrollLeft).toBe(scrolledTo);
  });

  it('never scrolls for the name column, which always shows', () => {
    const { scroller, name } = showRow(150, 80);
    scrollToCell(name);
    expect(scroller.scrollLeft).toBe(500);
  });
});

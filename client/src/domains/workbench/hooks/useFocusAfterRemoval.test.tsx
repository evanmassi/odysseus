import { useState } from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { RestingTooltipProvider, Tooltip } from '@shared/ui';

import { useFocusAfterRemoval } from './useFocusAfterRemoval';

interface ShownList {
  id: string;
  items: string[];
  parts?: string[];
}

function Board({ lists, hasTypedName = false }: { lists: ShownList[]; hasTypedName?: boolean }) {
  const rootRef = useFocusAfterRemoval<HTMLDivElement>();
  const [gone, setGone] = useState<readonly string[]>([]);
  const remove = (...ids: string[]) => setGone(current => [...current, ...ids]);
  const shown = (ids: readonly string[] = []) => ids.filter(id => !gone.includes(id));
  return (
    <div ref={rootRef}>
      <section data-focus-item>
        <button type="button">Fold</button>
        <button type="button" data-focus-name>
          Card
        </button>
        <input aria-label="Add box" />
        {lists
          .filter(list => shown(list.items).length)
          .map(list => (
            <ul key={list.id}>
              {shown(list.items).flatMap((id, at) => [
                <Tooltip key={id} content={`About ${id}`}>
                  <li data-focus-item data-testid={id}>
                    {hasTypedName ? (
                      <input aria-label={id} defaultValue={id} />
                    ) : (
                      <button type="button" data-focus-name>
                        {id}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(id, ...(at === 0 ? (list.parts ?? []) : []))}
                    >
                      Remove {id}
                    </button>
                    <button type="button" onClick={() => setTimeout(() => remove(id))}>
                      Remove {id} later
                    </button>
                  </li>
                </Tooltip>,
                at === 0 && shown(list.parts).length > 0 && (
                  <li key={`${id}-parts`}>
                    <ul>
                      {shown(list.parts).map(part => (
                        <li key={part} data-focus-item>
                          <button type="button" data-focus-name>
                            {part}
                          </button>
                          <button type="button" onClick={() => remove(part)}>
                            Remove {part}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </li>
                ),
              ])}
            </ul>
          ))}
      </section>
    </div>
  );
}

const show = (lists: ShownList[], hasTypedName = false) =>
  render(
    <RestingTooltipProvider>
      <Board lists={lists} hasTypedName={hasTypedName} />
    </RestingTooltipProvider>
  );

const button = (name: string) => screen.getByRole('button', { name });

function press(name: string) {
  act(() => button(name).focus());
  fireEvent.click(button(name));
}

const settled = () => act(() => new Promise(resolve => setTimeout(resolve, 20)));

describe('removing the item the keyboard is on', () => {
  it('lands on the next one, by its name', async () => {
    show([{ id: 'l', items: ['a', 'b', 'c'] }]);
    press('Remove b');
    await waitFor(() => expect(button('c')).toHaveFocus());
  });

  it('lands on the one before when it was the last', async () => {
    show([{ id: 'l', items: ['a', 'b'] }]);
    press('Remove b');
    await waitFor(() => expect(button('a')).toHaveFocus());
  });

  it('leaves the hover text of the item it lands on closed', async () => {
    show([{ id: 'l', items: ['a', 'b'] }]);
    press('Remove a');
    await waitFor(() => expect(button('b')).toHaveFocus());
    await settled();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('skips the parts that go with it', async () => {
    show([{ id: 'l', items: ['kit', 'b'], parts: ['part 1', 'part 2'] }]);
    press('Remove kit');
    await waitFor(() => expect(button('b')).toHaveFocus());
  });

  it('lands on the kit when its last part goes', async () => {
    show([{ id: 'l', items: ['kit', 'b'], parts: ['part 1'] }]);
    press('Remove part 1');
    await waitFor(() => expect(button('kit')).toHaveFocus());
  });

  it('lands in the neighboring list when its own goes', async () => {
    show([
      { id: 'l', items: ['a', 'b'] },
      { id: 'm', items: ['c'] },
      { id: 'n', items: ['d'] },
    ]);
    press('Remove c');
    await waitFor(() => expect(button('b')).toHaveFocus());
  });

  it('lands on the card when nothing is left', async () => {
    show([{ id: 'l', items: ['a'] }]);
    press('Remove a');
    await waitFor(() => expect(button('Card')).toHaveFocus());
  });

  it('lands on the row, not in its name box, so Ctrl+Z still undoes', async () => {
    show([{ id: 'l', items: ['a', 'b'] }], true);
    press('Remove a');
    await waitFor(() => expect(screen.getByTestId('b')).toHaveFocus());
  });
});

describe('when the keyboard is elsewhere', () => {
  it('stays in the box it went to', async () => {
    show([{ id: 'l', items: ['a', 'b'] }]);
    press('Remove a later');
    act(() => screen.getByRole('textbox', { name: 'Add box' }).focus());
    await settled();
    expect(screen.getByRole('textbox', { name: 'Add box' })).toHaveFocus();
  });

  it('stays nowhere after a click on empty space', async () => {
    show([{ id: 'l', items: ['a', 'b'] }]);
    press('Remove a later');
    act(() => button('Remove a later').blur());
    await settled();
    expect(screen.queryByRole('button', { name: 'a' })).not.toBeInTheDocument();
    expect(document.body).toHaveFocus();
  });
});

describe('while focus moves from one box to the next', () => {
  function SavingBox() {
    const rootRef = useFocusAfterRemoval<HTMLDivElement>();
    const [isSaved, setIsSaved] = useState(false);
    return (
      <div ref={rootRef} data-focus-item>
        <button type="button" data-focus-name>
          Row
        </button>
        <input aria-label="Amount" onBlur={() => setIsSaved(true)} />
        {isSaved && <span>Saved</span>}
        <button type="button">Unit</button>
      </div>
    );
  }

  it('lets it arrive when the box it leaves changes the page', async () => {
    render(<SavingBox />);
    const amount = screen.getByRole('textbox', { name: 'Amount' });
    act(() => amount.focus());
    const betweenBoxes = vi.spyOn(document, 'activeElement', 'get');
    betweenBoxes.mockReturnValue(document.body);
    const landed = vi.spyOn(button('Row'), 'focus');
    act(() => {
      fireEvent.focusOut(amount, { relatedTarget: button('Unit') });
    });
    await settled();
    betweenBoxes.mockRestore();
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(landed).not.toHaveBeenCalled();
  });
});

describe('removing behind a dialog', () => {
  it('waits for the dialog to go and the page to take focus again', async () => {
    const { container } = show([{ id: 'l', items: ['a', 'b'] }]);
    press('Remove a later');
    const dialog = document.createElement('div');
    const confirm = document.createElement('button');
    dialog.append(confirm);
    document.body.append(dialog);
    act(() => confirm.focus());
    container.setAttribute('inert', '');
    await settled();
    expect(confirm).toHaveFocus();
    dialog.remove();
    await settled();
    expect(button('b')).not.toHaveFocus();
    container.removeAttribute('inert');
    await waitFor(() => expect(button('b')).toHaveFocus());
  });
});

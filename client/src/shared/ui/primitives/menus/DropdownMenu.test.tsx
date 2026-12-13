import { useRef, useState } from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { DropdownMenu } from './DropdownMenu';
import { MenuItem } from './MenuItem';

function Sizes() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isNaming, setIsNaming] = useState(false);
  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setIsOpen(true)}>
        Size
      </button>
      <DropdownMenu isOpen={isOpen} onClose={() => setIsOpen(false)} triggerRef={triggerRef} portal>
        <MenuItem label="96 wells" onClick={() => setIsOpen(false)} />
        <MenuItem
          label="Name it…"
          onClick={() => {
            setIsOpen(false);
            setIsNaming(true);
          }}
        />
      </DropdownMenu>
      {isNaming && <input ref={element => element?.focus()} aria-label="Name" />}
    </>
  );
}

async function openSizes() {
  render(<Sizes />);
  fireEvent.click(screen.getByRole('button', { name: 'Size' }));
  await waitFor(() => expect(screen.getByRole('menuitem', { name: '96 wells' })).toHaveFocus());
}

const trigger = () => screen.getByRole('button', { name: 'Size' });

describe('where a menu leaves focus', () => {
  it('goes back to its button after a choice', async () => {
    await openSizes();
    fireEvent.click(screen.getByRole('menuitem', { name: '96 wells' }));
    expect(trigger()).toHaveFocus();
  });

  it('goes back to its button on Escape', async () => {
    await openSizes();
    fireEvent.keyDown(screen.getByRole('menuitem', { name: '96 wells' }), { key: 'Escape' });
    expect(trigger()).toHaveFocus();
  });

  it('stays where the choice put it', async () => {
    await openSizes();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Name it…' }));
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  });

  it('never passes through its button when a press elsewhere closes it', async () => {
    await openSizes();
    const focused = vi.fn();
    trigger().addEventListener('focus', focused);
    await act(async () => {
      fireEvent.mouseDown(document.body);
    });
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    expect(focused).not.toHaveBeenCalled();
  });
});

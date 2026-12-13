import { fireEvent, render, screen } from '@testing-library/react';

import { ConfirmDialog } from './ConfirmDialog';

function showDialog() {
  const onConfirm = vi.fn();
  render(
    <ConfirmDialog
      isOpen
      variant="danger"
      title="Clear this computer?"
      message={<button type="button">Protocol</button>}
      confirmText="Remove and log out"
      onConfirm={onConfirm}
      onCancel={vi.fn()}
    />
  );
  return onConfirm;
}

const pressEnterOn = (name: string) =>
  fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });

describe('pressing Enter in a confirm dialog', () => {
  it('leaves Cancel and links in the message to act for themselves', () => {
    const onConfirm = showDialog();
    pressEnterOn('Protocol');
    pressEnterOn('Cancel');
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirms from the confirm button and from anywhere that isn’t a button', () => {
    const onConfirm = showDialog();
    pressEnterOn('Remove and log out');
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });
});

import { renderHook } from '@testing-library/react';

import { useWorkbenchStore } from '../stores/workbenchStore';
import { blankProtocol } from '../utils/protocolFile/blankProtocol';

import { useTypedText } from './useTypedText';

describe('text still unsaved when its box goes away', () => {
  const typeThenClose = (meanwhile: () => void) => {
    const save = vi.fn();
    const { result, unmount } = renderHook(() => useTypedText(save));
    result.current.type('Lot 42');
    meanwhile();
    unmount();
    return save;
  };

  it('is saved when the box is removed', () => {
    expect(typeThenClose(() => undefined)).toHaveBeenCalledWith('Lot 42');
  });

  it('never lands in a protocol opened over the one it was typed in', () => {
    const save = typeThenClose(() =>
      useWorkbenchStore.getState().openProtocol(blankProtocol(), 'other.json')
    );
    expect(save).not.toHaveBeenCalled();
  });
});

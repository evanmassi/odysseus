import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { ReagentQuickScanBar } from './ReagentQuickScanBar';

vi.mock('@domains/lab-management', () => ({
  useBarcodeResolver: () => ({
    isResolving: false,
    resolve: () =>
      Promise.resolve({
        status: 'match',
        match: { catalog: 'reagent', itemId: 'i1', itemName: 'Scanned item', lotId: null },
      }),
  }),
}));

vi.mock('@domains/reagents/hooks', () => ({
  useAddReagentBarcodeMutation: () => ({ isPending: false, mutate: vi.fn() }),
}));

const scanBox = () => screen.getByRole('textbox', { name: 'Scan barcode' });

describe('the menu a scan opens', () => {
  it('goes back to the scan box on Escape, ready for the next scan', async () => {
    render(<ReagentQuickScanBar items={[]} onViewItem={vi.fn()} onRecordTransaction={vi.fn()} />);
    fireEvent.change(scanBox(), { target: { value: '0123' } });
    fireEvent.keyDown(scanBox(), { key: 'Enter' });
    const view = await screen.findByRole('menuitem', { name: 'View Item' });
    await waitFor(() => expect(view).toHaveFocus());
    fireEvent.keyDown(view, { key: 'Escape' });
    expect(scanBox()).toHaveFocus();
    expect(scanBox()).toHaveValue('');
  });
});

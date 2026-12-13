import { useState, type ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { listsAnswered, lookUpListed } from '../../../utils/materials/fixtures/listedNames';
import { guessMaterial } from '../../../utils/materials/materialGuesser';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { WorkbenchMaterialSelector } from './WorkbenchMaterialSelector';

vi.mock('../../../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../../../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

function DonorPick() {
  const [donors, setDonors] = useState([{ value: 'd1', label: 'D2044' }]);
  const [chosen, setChosen] = useState<string>();
  return (
    <WorkbenchMaterialSelector
      label="Which donor"
      newLabel="New donor…"
      example="Donor 2"
      options={donors}
      value={chosen}
      shouldTypeWhenEmpty={false}
      isInstanceSelector
      onPick={setChosen}
      onCreate={name => {
        setDonors(current => [...current, { value: 'd2', label: name }]);
        setChosen('d2');
      }}
    />
  );
}

describe('a New … box', () => {
  beforeEach(() => {
    lookUpListed.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('uses Escape up, so the panel around it stays open', () => {
    render(<DonorPick />, { wrapper });
    fireEvent.click(screen.getByRole('combobox', { name: 'Which donor' }));
    fireEvent.click(screen.getByRole('option', { name: 'New donor…' }));
    const typing = screen.getByRole('textbox', { name: 'Which donor, new to Materials' });
    expect(fireEvent.keyDown(typing, { key: 'Escape' })).toBe(false);
    expect(screen.getByRole('combobox', { name: 'Which donor' })).toBeInTheDocument();
  });

  it('shows a check beside what it saved, then lets it go', () => {
    vi.useFakeTimers();
    render(<DonorPick />, { wrapper });
    fireEvent.click(screen.getByRole('combobox', { name: 'Which donor' }));
    fireEvent.click(screen.getByRole('option', { name: 'New donor…' }));
    const typing = screen.getByRole('textbox', { name: 'Which donor, new to Materials' });
    fireEvent.change(typing, { target: { value: 'D9999' } });
    fireEvent.blur(typing);

    const box = screen.getByRole('combobox', { name: 'Which donor' });
    expect(box).toHaveTextContent('D9999');
    expect(screen.getByRole('img', { name: 'Saved' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole('img', { name: 'Saved' })).toHaveClass('opacity-0');
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByRole('img', { name: 'Saved' })).not.toBeInTheDocument();
    expect(box).toHaveTextContent('D9999');
  });

  it('adds nothing to a protocol opened over the one its name was typed in', () => {
    const onCreate = vi.fn();
    const { unmount } = render(
      <WorkbenchMaterialSelector
        label="Add a marker"
        newLabel="New marker…"
        example="CD4 BV421 RPA-T4"
        options={[]}
        onPick={() => undefined}
        onCreate={onCreate}
      />,
      { wrapper }
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a marker, new to Materials' }), {
      target: { value: 'CD8 PE' },
    });
    act(() => useWorkbenchStore.getState().openProtocol(blankProtocol(), 'other.json'));
    unmount();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('says what is already there while it is typed, and Enter adds nothing', () => {
    const onCreate = vi.fn();
    render(
      <WorkbenchMaterialSelector
        label="Add a marker"
        newLabel="New marker…"
        example="CD4 BV421 RPA-T4"
        options={[]}
        typedNote={text =>
          text.trim() === 'CD3 BV421' ? 'CD3 BV421 is already in this panel' : undefined
        }
        onPick={vi.fn()}
        onCreate={onCreate}
      />,
      { wrapper }
    );
    const typing = screen.getByRole('textbox', { name: 'Add a marker, new to Materials' });
    fireEvent.change(typing, { target: { value: 'CD3 BV421' } });
    expect(screen.getByRole('status')).toHaveTextContent('CD3 BV421 is already in this panel');
    fireEvent.keyDown(typing, { key: 'Enter' });
    expect(onCreate).not.toHaveBeenCalled();
    expect(typing).toHaveValue('CD3 BV421');
    fireEvent.change(typing, { target: { value: 'CD4 FITC' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('hands what the lists say about the typed name to what it creates', async () => {
    const onCreate = vi.fn();
    render(
      <WorkbenchMaterialSelector
        label="Add dilution"
        newLabel="New material…"
        example="Drug X"
        options={[]}
        onPick={vi.fn()}
        onCreate={onCreate}
      />,
      { wrapper }
    );
    const typing = screen.getByRole('textbox', { name: 'Add dilution, new to Materials' });
    fireEvent.change(typing, { target: { value: 'NCI-H1975' } });
    await listsAnswered('ncih1975');
    fireEvent.keyDown(typing, { key: 'Enter' });
    const [[typed, known]] = onCreate.mock.calls;
    expect(guessMaterial(typed, known)).toMatchObject({ group: 'bio', type: 'Cell line' });
  });

  it('never looks up a new donor or lot in the lists', async () => {
    render(<DonorPick />, { wrapper });
    fireEvent.click(screen.getByRole('combobox', { name: 'Which donor' }));
    fireEvent.click(screen.getByRole('option', { name: 'New donor…' }));
    const typing = screen.getByRole('textbox', { name: 'Which donor, new to Materials' });
    fireEvent.change(typing, { target: { value: 'NCI-H1975' } });
    await act(() => new Promise(resolve => setTimeout(resolve, 400)));
    expect(lookUpListed).not.toHaveBeenCalled();
  });
});

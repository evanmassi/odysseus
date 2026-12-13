import { act, fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { useMaterialMemoryStore } from '../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { materialFromGuess } from '../../../utils/materials/materialItems';
import { EMPTY_LAB_MEMORY } from '../../../utils/materials/materialMemory';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { WorkbenchConjugateField } from './WorkbenchConjugateField';
import { WorkbenchFluorAddDialog } from './WorkbenchFluorAddDialog';

const QX_700 = { name: 'Qx 700', lasers: [640], peak: 700 };

const antibody = (name: string, conjugate: string) => {
  const item = materialFromGuess(
    { group: 'ab', type: 'Antibody', name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  return { ...item, id: name, values: { ...item.values, conjugate } };
};

const protocolNow = () => useWorkbenchStore.getState().protocol;
const conjugates = () => protocolNow().materials.items.map(item => item.values['conjugate']);

function ConjugateOfFirst() {
  const value = useWorkbenchStore(state => state.protocol.materials.items[0].values['conjugate']);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  return (
    <WorkbenchConjugateField
      value={value}
      label="Conjugate"
      includesOtherConjugates
      inputClassName=""
      onChange={text =>
        updateProtocol(draft => {
          draft.materials.items[0].values['conjugate'] = text;
        })
      }
    />
  );
}

function openConjugates(...held: string[]) {
  const protocol = produce(blankProtocol(), draft => {
    draft.fluors.push(QX_700);
    draft.materials.items.push(...held.map((name, at) => antibody(`CD${at + 3}`, name)));
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'fluors.json');
  useMaterialMemoryStore.setState({ memory: { ...EMPTY_LAB_MEMORY, fluors: { qx700: QX_700 } } });
  render(
    <>
      <ConjugateOfFirst />
      <WorkbenchFluorAddDialog />
    </>
  );
  fireEvent.focus(screen.getByRole('combobox', { name: 'Conjugate' }));
}

const editEntries = () => screen.queryAllByRole('option', { name: /^Edit / });

describe('correcting a fluor of your own', () => {
  it('is offered for a fluor in the file, not for a built-in one', () => {
    openConjugates('Qx 700');
    expect(editEntries().map(entry => entry.textContent)).toEqual(['Edit "Qx 700"…']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Conjugate' }), {
      target: { value: 'BV421' },
    });
    expect(screen.getByRole('option', { name: /BV421/ })).toBeInTheDocument();
    expect(editEntries()).toEqual([]);
  });

  it('comes first in the full list and after the fluor itself while its name is typed', () => {
    openConjugates('Qx 700');
    const shown = () => screen.getAllByRole('option').map(option => option.textContent);
    expect(shown()[0]).toBe('Edit "Qx 700"…');
    fireEvent.change(screen.getByRole('combobox', { name: 'Conjugate' }), {
      target: { value: 'qx 700' },
    });
    expect(shown()).toEqual(['Qx 700(700 nm)', 'Edit "Qx 700"…']);
  });

  it('opens the box filled in, and saving corrects the fluor everywhere it is used', () => {
    openConjugates('Qx 700', 'qx-700', 'PE');
    fireEvent.mouseDown(editEntries()[0]);
    expect(screen.getByLabelText('Name')).toHaveValue('Qx 700');
    expect(screen.getByRole('checkbox', { name: 'Red 640' })).toBeChecked();
    expect(screen.getByLabelText('Emission peak')).toHaveValue('700');

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Qx 720' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Red 640' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Yellow-green 561' }));
    fireEvent.change(screen.getByLabelText('Emission peak'), { target: { value: '720' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(protocolNow().fluors).toEqual([{ name: 'Qx 720', lasers: [561], peak: 720 }]);
    expect(conjugates()).toEqual(['Qx 720', 'Qx 720', 'PE']);
    expect(useMaterialMemoryStore.getState().memory.fluors).toEqual({
      qx720: { name: 'Qx 720', lasers: [561], peak: 720 },
    });
    expect(screen.queryByLabelText('Emission peak')).not.toBeInTheDocument();
  });

  it('is undone in one step', () => {
    openConjugates('Qx 700', 'Qx 700');
    fireEvent.mouseDown(editEntries()[0]);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Qx 720' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    act(() => useWorkbenchStore.getState().undo());
    expect(protocolNow().fluors).toEqual([QX_700]);
    expect(conjugates()).toEqual(['Qx 700', 'Qx 700']);
  });
});

import { useWorkbenchStore } from '../../stores/workbenchStore';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';
import { blankProtocol } from '../protocolFile/blankProtocol';

import { countBareNumbersAsCells } from './cellUnits';

import type { MaterialItem, SampleEntry } from '@odysseus/shared-schemas';

const { getState } = useWorkbenchStore;

const material = (id: string, name: string, type: string): MaterialItem => ({
  id,
  group: 'bio',
  type,
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});
const RAJI = material('raji', 'Raji', 'Cell line');
const DRUG = material('drug', 'Drug X', 'Drug or inhibitor');

function openPlate(
  materials: MaterialItem[],
  wells: Record<string, SampleEntry & { valueId: 'raji' | 'drug' }>
) {
  const protocol = blankProtocol();
  protocol.materials.items.push(...materials);
  protocol.plateMaps.push(
    plateMapWith({
      plates: [{ id: 'p', labware: '96', name: '' }],
      lines: [
        {
          id: 'l',
          name: '',
          role: 'auto',
          values: [
            { id: 'raji', text: 'Raji' },
            { id: 'drug', text: 'Drug X' },
          ],
        },
      ],
      samples: Object.fromEntries(
        Object.entries(wells).map(([well, entry]) => [`p:${well}`, { l: entry }])
      ),
    })
  );
  getState().openProtocol(protocol, 'cells.json');
}

const entryAt = (well: string) => getState().protocol.plateMaps[0].samples[`p:${well}`]['l'];
const typeAmount = (well: string, amount: string) =>
  getState().updateProtocol(draft => {
    draft.plateMaps[0].samples[`p:${well}`]['l'].amount = amount;
  });
const retitle = () =>
  getState().updateProtocol(draft => {
    draft.title = 'Something else';
  });

describe('a number with no unit in a well', () => {
  it('counts as cells when the well holds a cell, and stays bare for anything else', () => {
    openPlate([RAJI, DRUG], {
      A1: { valueId: 'raji', amount: '2e4' },
      A2: { valueId: 'drug', amount: '10' },
      A3: { valueId: 'raji', amount: '5', unit: '%' },
    });
    expect(['A1', 'A2', 'A3'].map(well => entryAt(well).unit)).toEqual(['cells', undefined, '%']);
    expect(getState().board.names.has('raji total needed')).toBe(true);
  });

  it('counts as cells once the name in the well is added to Materials as a cell', () => {
    openPlate([], { A1: { valueId: 'raji', amount: '2e4' } });
    expect(entryAt('A1').unit).toBeUndefined();
    getState().updateProtocol(draft => {
      draft.materials.items.push(RAJI);
    });
    expect(entryAt('A1').unit).toBe('cells');
  });

  it('waits while it is being typed, so it can still become a ratio', () => {
    openPlate([RAJI], { A1: { valueId: 'raji' } });
    typeAmount('A1', '1');
    typeAmount('A1', '10');
    expect(entryAt('A1').unit).toBeUndefined();
    typeAmount('A1', '10:1');
    retitle();
    expect(entryAt('A1')).toMatchObject({ amount: '10:1' });
    expect(entryAt('A1').unit).toBeUndefined();
  });

  it('counts as cells as soon as its box is left', () => {
    openPlate([RAJI], { A1: { valueId: 'raji' } });
    typeAmount('A1', '2e4');
    getState().updateProtocol(draft => countBareNumbersAsCells(draft));
    expect(entryAt('A1').unit).toBe('cells');
  });
});

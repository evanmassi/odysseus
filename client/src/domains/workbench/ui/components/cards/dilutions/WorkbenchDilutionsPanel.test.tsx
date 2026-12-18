import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useLabMemoryStore } from '../../../../stores/labMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { firstCardOrNew } from '../../../../utils/cards/createCard';
import { listsAnswered, lookUpListed } from '../../../../utils/materials/fixtures/listedNames';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/labMemory';
import { materialFromGuess } from '../../../../utils/materials/materialItems';
import { plateMapWith } from '../../../../utils/plateMap/fixtures/plateMaps';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';
import { TOP_AMOUNT, TOP_CONCENTRATION, TOP_DILUTION } from '../../../../utils/terms/termList';

import { WorkbenchDilutionsPanel } from './WorkbenchDilutionsPanel';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

vi.mock('../../../../services/ReferenceListService', async () => ({
  ReferenceListService: {
    lookup: (await import('../../../../utils/materials/fixtures/listedNames')).lookUpListed,
  },
}));

const materialNamed = (id: string, name: string) => {
  const item = materialFromGuess(
    { group: 'chem', type: 'Drug or inhibitor', name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  item.id = id;
  return item;
};

function openDilutions(fill: (draft: Protocol) => void = () => undefined) {
  const protocol = produce(blankProtocol(), draft => {
    fill(draft);
    firstCardOrNew(draft, 'dilutions', draft.pages[0].id);
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'dilutions.json');
  const card = protocol.cards.find(candidate => candidate.type === 'dilutions');
  if (card?.type !== 'dilutions') throw new Error('no Dilutions card');
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RestingTooltipProvider>
        <WorkbenchDilutionsPanel card={card} />
      </RestingTooltipProvider>
    </QueryClientProvider>
  );
}

describe('starting a dilution with a new material', () => {
  beforeEach(() => {
    lookUpListed.mockClear();
  });

  it('files a name only the lists know the way they say, once they answer', async () => {
    openDilutions();
    fireEvent.click(screen.getByRole('button', { name: 'Add dilution' }));
    const typing = screen.getByRole('textbox', { name: 'Add dilution, new to Materials' });
    fireEvent.change(typing, { target: { value: 'NCI-H1975' } });
    await listsAnswered('ncih1975');
    fireEvent.keyDown(typing, { key: 'Enter' });
    const [created] = useWorkbenchStore.getState().protocol.materials.items;
    expect([created?.name, created?.group, created?.type]).toEqual([
      'NCI-H1975',
      'bio',
      'Cell line',
    ]);
  });
});

describe('starting a dilution with a material that is set aside', () => {
  beforeEach(() => useLabMemoryStore.setState({ memory: EMPTY_LAB_MEMORY }));

  const typeSetAside = (fill: (item: MaterialItem) => void, typed: string) => {
    openDilutions(draft => {
      const item = materialNamed('m', 'Drug X');
      item.isSetAside = true;
      fill(item);
      draft.materials.items.push(item);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add dilution' }));
    const typing = screen.getByRole('textbox', { name: 'Add dilution, new to Materials' });
    fireEvent.change(typing, { target: { value: typed } });
    fireEvent.keyDown(typing, { key: 'Enter' });
    return useWorkbenchStore.getState().protocol;
  };

  it('brings it back instead of adding another, with the stock that was typed', () => {
    const { materials, series } = typeSetAside(() => undefined, 'Drug X 1 mM');
    expect(materials.items).toMatchObject([
      {
        id: 'm',
        isSetAside: false,
        values: { 'stock-concentration': '1' },
        units: { 'stock-concentration': 'mM' },
      },
    ]);
    expect(Object.values(series)).toMatchObject([{ materialId: 'm' }]);
  });

  it('keeps the stock it already had', () => {
    const { materials } = typeSetAside(item => {
      item.values['stock-concentration'] = '10';
      item.units['stock-concentration'] = 'µM';
    }, 'Drug X 1 mM');
    expect(materials.items).toMatchObject([
      {
        id: 'm',
        isSetAside: false,
        values: { 'stock-concentration': '10' },
        units: { 'stock-concentration': 'µM' },
      },
    ]);
  });
});

describe('a dilution’s top', () => {
  const openWithTop = (top: string, unit = 'µM', valueUnit = 'µM') =>
    openDilutions(draft => {
      draft.materials.items.push(materialNamed('m', 'Drug'));
      draft.values.items.push({ id: 'v', name: 'Top dose', value: '10', unit: valueUnit });
      draft.series['s'] = { top, unit, dilutionFactor: '3', materialId: 'm' };
    });

  const topField = () => screen.getByRole('textbox', { name: TOP_CONCENTRATION.word });

  it('is fine when it names a value, and marked when nothing can read it', () => {
    openWithTop('{Top dose|v}');
    expect(topField()).toHaveValue('Top dose');
    expect(topField()).not.toHaveAttribute('aria-invalid', 'true');
    cleanup();
    openWithTop('Top dos');
    expect(topField()).toHaveAttribute('aria-invalid', 'true');
  });

  it('is named after its unit, the unit of the value it names, or Top conc. while empty', () => {
    const label = (top: string, unit: string, valueUnit?: string) => {
      openWithTop(top, unit, valueUnit);
      const [found] = [TOP_CONCENTRATION, TOP_DILUTION, TOP_AMOUNT].filter(term =>
        screen.queryByRole('textbox', { name: term.word })
      );
      cleanup();
      return found.word;
    };
    expect(label('', '')).toBe('Top conc.');
    expect(label('100', '1:N')).toBe('Top dil.');
    expect(label('{Top dose|v}', '', '1:N')).toBe('Top dil.');
    expect(label('{Top dose|v}', '', 'cells')).toBe('Top amount');
  });
});

describe('the boxes of a dilution', () => {
  const own = (name: string, value: string, unit = '') => ({
    id: `own-${name}`,
    row: 'row',
    name,
    value,
    unit,
  });
  const assaySetup = (name: string, value: string, unit = '') => ({
    id: `setup-${name}`,
    name,
    value,
    unit,
  });
  const openWith = (
    series: Partial<Extract<Protocol['series'][string], { top: string }>>,
    items: Protocol['values']['items'] = []
  ) =>
    openDilutions(draft => {
      draft.materials.items.push(materialNamed('m', 'Drug'));
      draft.values.rows.push({ id: 'row', materialId: 'm' });
      draft.values.items.push(...items);
      draft.series['s'] = { top: '', unit: '', dilutionFactor: '', materialId: 'm', ...series };
    });
  const box = (name: string) => screen.getByRole('textbox', { name });
  const unitBox = () => screen.getByRole('combobox', { name: /^Top .*, unit$/ });
  const pickUnit = (unit: string) => {
    fireEvent.click(unitBox());
    fireEvent.click(screen.getByRole('option', { name: unit }));
  };
  const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
  const savedSeries = () => useWorkbenchStore.getState().protocol.series['s'];
  const savedValue = (id: string) =>
    useWorkbenchStore.getState().protocol.values.items.find(item => item.id === id);

  it('show the unit of the value the top names, and change it on the value', () => {
    openWith({ top: 'Start', unit: 'MOI' }, [assaySetup('Start', '300', 'nM')]);
    expect(box('Top conc.')).toHaveValue('Start');
    expect(unitBox()).toHaveTextContent('nM');
    pickUnit('µM');
    expect(savedValue('setup-Start')).toMatchObject({ value: '300', unit: 'µM' });
    expect(unitBox()).toHaveTextContent('µM');
  });

  it('show a calculation’s unit without offering another', () => {
    openDilutions(draft => {
      draft.materials.items.push(materialNamed('m', 'Drug'));
      draft.calculations.items.push({ id: 'c', name: 'Start', formula: '3 µM ÷ 10', unit: 'auto' });
      draft.series['s'] = { top: 'Start', unit: '', dilutionFactor: '', materialId: 'm' };
    });
    expect(box('Top conc.')).toHaveValue('Start');
    expect(screen.queryByRole('combobox', { name: /^Top .*, unit$/ })).not.toBeInTheDocument();
    expect(screen.getByText('nM')).toBeInTheDocument();
  });

  it('leave out a virus whose top names an MOI, and show a top once left on MOI', () => {
    openWith({ top: 'Start', unit: '' }, [assaySetup('Start', '10', 'MOI')]);
    expect(screen.getByText('Add a dilution series')).toBeInTheDocument();
    cleanup();
    openWith({ top: 'Start', unit: 'MOI' }, [assaySetup('Start', '300', 'nM')]);
    expect(box('Top conc.')).toHaveValue('Start');
  });

  it('are filled in with what the drug’s row in Values already holds', () => {
    openWith({}, [
      own('Top conc.', '300', 'nM'),
      own('Dil. factor', '3'),
      own('Points', '8'),
      own('Replicates', '2'),
    ]);
    expect(
      ['Top conc.', 'Dil. factor', 'Points', 'Replicates'].map(
        name => screen.getByRole<HTMLInputElement>('textbox', { name }).value
      )
    ).toEqual(['300', '3', '8', '2']);
    expect(unitBox()).toHaveTextContent('nM');
    type('Top conc.', '500');
    pickUnit('µM');
    expect(savedValue('own-Top conc.')).toMatchObject({ value: '500', unit: 'µM' });
  });

  it('show Assay setup’s numbers faded until one is typed over, and again once it is cleared', () => {
    openWith({}, [
      assaySetup('Top conc.', '300', 'nM'),
      assaySetup('Dil. factor', '3'),
      assaySetup('Points', '8'),
      assaySetup('Replicates', '2'),
    ]);
    for (const [name, faded] of [
      ['Top conc.', '300'],
      ['Dil. factor', '3'],
      ['Points', '8'],
      ['Replicates', '2'],
    ]) {
      expect(box(name)).toHaveValue('');
      expect(box(name)).toHaveAttribute('placeholder', faded);
    }
    expect(unitBox()).toHaveTextContent('nM');
    expect(screen.getByText('300 nM · 1:3 · 8 points')).toBeInTheDocument();
    type('Top conc.', '5');
    type('Top conc.', '50');
    expect(savedSeries()).toMatchObject({ top: '50', unit: 'nM' });
    expect(savedValue('setup-Top conc.')).toMatchObject({ value: '300', unit: 'nM' });
    type('Top conc.', '');
    expect(box('Top conc.')).toHaveAttribute('placeholder', '300');
    type('Points', '6');
    fireEvent.blur(box('Points'));
    fireEvent.click(screen.getByRole('button', { name: 'Use the points set in Assay setup' }));
    expect(box('Points')).toHaveAttribute('placeholder', '8');
    expect(box('Points')).toHaveValue('');
  });

  it('show both parts of an Assay setup ratio faded', () => {
    openWith({}, [assaySetup('Top amount', '8:1', 'N:N')]);
    expect(box('Top amount, first part')).toHaveAttribute('placeholder', '8');
    expect(box('Top amount, second part')).toHaveAttribute('placeholder', '1');
  });
});

describe('drugs in the same wells', () => {
  const twoDrugs = () =>
    openDilutions(draft => {
      draft.materials.items.push(materialNamed('a1', 'Drug A1'), materialNamed('a2', 'Drug A2'));
      draft.series['sA1'] = { top: '10', unit: 'µM', dilutionFactor: '3', materialId: 'a1' };
      draft.series['sA2'] = { top: '2', unit: 'µM', dilutionFactor: '3', materialId: 'a2' };
      draft.plateMaps.push(
        plateMapWith({
          plates: [{ id: 'p', labware: '96', name: '' }],
          lines: [
            { id: 'a1', name: '', role: 'auto', values: [{ id: 'a1', text: 'Drug A1' }] },
            { id: 'a2', name: '', role: 'auto', values: [{ id: 'a2', text: 'Drug A2' }] },
          ],
          samples: Object.fromEntries(
            ['A', 'B'].flatMap(row =>
              [0, 1, 2].map(step => [
                `p:${row}${step + 1}`,
                {
                  a1: { valueId: 'a1', seriesId: 'sA1', seriesPoint: step },
                  a2: { valueId: 'a2', seriesId: 'sA2', seriesPoint: step },
                },
              ])
            )
          ),
        })
      );
    });
  const saved = () => useWorkbenchStore.getState().protocol.series;

  afterEach(cleanup);

  it('says so on each, and dilutes them together or separately at a click', () => {
    twoDrugs();
    expect(screen.getByText('Drug A2 is in the same wells')).toBeInTheDocument();
    expect(screen.getByText('Drug A1 is in the same wells')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Dilute together' })[0]);
    expect(saved()['sA2']).toMatchObject({ togetherWith: 'sA1' });
    expect(screen.getByText('Drug A1 + Drug A2')).toBeInTheDocument();
    expect(screen.queryByText(/is in the same wells/)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Drug A1 top conc.' })).toHaveValue('10');
    expect(screen.getByRole('textbox', { name: 'Drug A2 top conc.' })).toHaveValue('2');
    fireEvent.click(screen.getByRole('button', { name: 'Dilute separately' }));
    expect(saved()['sA2']).not.toHaveProperty('togetherWith');
    expect(screen.getByText('Drug A2 is in the same wells')).toBeInTheDocument();
  });

  it('changes one drug’s top conc. and both drugs’ dil. factor', () => {
    twoDrugs();
    fireEvent.click(screen.getAllByRole('button', { name: 'Dilute together' })[0]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Drug A2 top conc.' }), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Dil. factor' }), {
      target: { value: '2' },
    });
    expect([saved()['sA1'], saved()['sA2']]).toMatchObject([
      { top: '10', dilutionFactor: '2' },
      { top: '5', dilutionFactor: '2' },
    ]);
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useMaterialMemoryStore } from '../../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { BUILT_IN_CYTOMETERS } from '../../../../utils/flowCytometry/cytometerCatalog';
import { EMPTY_LAB_MEMORY } from '../../../../utils/materials/materialMemory';
import { blankProtocol } from '../../../../utils/protocolFile/blankProtocol';

import { WorkbenchFlowCytometryPanel } from './WorkbenchFlowCytometryPanel';

import type { FlowCytometryPanel, MaterialItem } from '@odysseus/shared-schemas';

vi.mock('../../../../services/ReferenceListService', () => ({
  ReferenceListService: { lookup: () => Promise.resolve([]) },
}));

const antibody = (
  id: string,
  name: string,
  type: string,
  conjugate: string,
  isSetAside = true
): MaterialItem => ({
  id,
  group: 'ab',
  type,
  name,
  shownFields: ['conjugate'],
  values: { conjugate },
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside,
  recipe: [],
});

const panel: FlowCytometryPanel = {
  id: 'panel',
  title: 'Flow cytometry',
  cytometer: BUILT_IN_CYTOMETERS[0],
  markers: [
    {
      id: 'cd19',
      materialId: 'cd19-biotin',
      detectorId: BUILT_IN_CYTOMETERS[0].lasers[0].detectors[0].id,
      staining: 'Surface',
      secondary: { materialId: 'sa-pe', staining: 'Secondary' },
    },
  ],
  stains: [
    {
      id: 'full',
      name: 'Full stain',
      markerIds: ['cd19'],
      plus: [{ id: 'fc', materialId: 'fc-block', staining: 'Fc block' }],
    },
  ],
};

const shownPanel = () => useWorkbenchStore.getState().protocol.flowCytometryPanels[0];

function OpenPanel() {
  const open = useWorkbenchStore(state => state.protocol.flowCytometryPanels[0]);
  const pageId = useWorkbenchStore(state => state.protocol.pages[0].id);
  return <WorkbenchFlowCytometryPanel panel={open} pageId={pageId} />;
}

function showPanel(materials: MaterialItem[], opened: FlowCytometryPanel) {
  const protocol = produce(blankProtocol(), draft => {
    draft.materials.items.push(...materials);
    draft.flowCytometryPanels.push(opened);
  });
  useWorkbenchStore.getState().openProtocol(protocol, 'panel.json');
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RestingTooltipProvider>
        <OpenPanel />
      </RestingTooltipProvider>
    </QueryClientProvider>
  );
}

describe('a panel whose materials are set aside', () => {
  it('says they are set aside, not removed', () => {
    showPanel(
      [
        antibody('cd19-biotin', 'CD19 Biotin', 'Antibody', 'Biotin'),
        antibody('sa-pe', 'SA-PE', 'Secondary reagent', 'PE'),
        antibody('fc-block', 'Fc block X', 'Fc block', ''),
      ],
      panel
    );
    expect(screen.queryAllByText(/removed from Materials/)).toHaveLength(0);
    expect(screen.getAllByText(/set aside in Materials/)).toHaveLength(6);
  });
});

describe('the step an other reagent goes in', () => {
  const fcBlock = antibody('fc-block', 'Human TruStain FcX', 'Fc block', '', false);
  const unstained = (plus: FlowCytometryPanel['stains'][number]['plus']): FlowCytometryPanel => ({
    ...panel,
    markers: [],
    stains: [{ id: 'unstained', name: 'Unstained', markerIds: [], plus }],
  });

  it('starts an Fc block added to an unstained control in the Fc block step', () => {
    showPanel([fcBlock], unstained([]));
    fireEvent.click(screen.getByRole('combobox', { name: '+ Add' }));
    fireEvent.click(screen.getByRole('option', { name: /Human TruStain FcX/ }));
    expect(shownPanel().stains[0].plus).toMatchObject([
      { materialId: 'fc-block', staining: 'Fc block' },
    ]);
  });

  it('is picked beside the reagent', () => {
    showPanel([fcBlock], unstained([{ id: 'fc', materialId: 'fc-block', staining: 'Viability' }]));
    const step = screen.getByRole('combobox', {
      name: 'Staining of Human TruStain FcX in Unstained',
    });
    expect(step).toHaveTextContent('Viability');
    fireEvent.click(step);
    fireEvent.click(screen.getByRole('option', { name: 'Surface' }));
    expect(shownPanel().stains[0].plus).toEqual([
      { id: 'fc', materialId: 'fc-block', staining: 'Surface' },
    ]);
    expect(step).toHaveTextContent('Surface');
  });
});

describe('a typed marker in spectral mode', () => {
  const [, spectral] = BUILT_IN_CYTOMETERS;
  const onSpectral = (markers: FlowCytometryPanel['markers'] = []): FlowCytometryPanel => ({
    ...panel,
    cytometer: spectral,
    markers,
    stains: [],
  });
  const typeMarker = (laser: string, text: string) => {
    const box = screen.getByRole('textbox', {
      name: `Add a marker on ${laser}, new to Materials`,
    });
    fireEvent.change(box, { target: { value: text } });
    fireEvent.keyDown(box, { key: 'Enter' });
  };
  const detectors = () => shownPanel().markers.map(row => row.detectorId);

  it('lands where its fluor peaks, as one picked from Materials does', () => {
    showPanel([], onSpectral());
    typeMarker('Violet', 'CD4 BV785');
    typeMarker('Violet', 'CD8 APC');
    expect(detectors()).toEqual(['V18', 'R1']);
  });

  it('lands where a fluor of your own peaks, though the file has not seen it yet', () => {
    useMaterialMemoryStore.setState({
      memory: {
        ...EMPTY_LAB_MEMORY,
        fluors: { qx700: { name: 'Qx 700', lasers: [640], peak: 700 } },
      },
    });
    showPanel([], onSpectral());
    typeMarker('Violet', 'CD4 Qx 700');
    expect(detectors()).toEqual(['R3']);
  });

  it('takes the first open detector of the laser when its fluor is unknown', () => {
    showPanel([], onSpectral());
    typeMarker('Violet', 'CD4');
    expect(detectors()).toEqual(['V1']);
  });
});

describe('changing the secondary of a marker', () => {
  const setUp = () => {
    showPanel(
      [
        antibody('cd19-biotin', 'CD19 Biotin', 'Antibody', 'Biotin', false),
        antibody('sa-pe', 'SA-PE', 'Secondary reagent', 'PE', false),
        antibody('sa-apc', 'SA-APC', 'Secondary reagent', 'APC', false),
      ],
      panel
    );
    fireEvent.click(screen.getByRole('button', { name: /^Change the secondary of/ }));
  };
  const selector = () => screen.queryByRole('combobox', { name: 'Secondary' });
  const changeButton = () => screen.queryByRole('button', { name: /^Change the secondary of/ });
  const focused = () => document.activeElement as HTMLElement;
  const choose = (option: RegExp) => {
    const list = document.getElementById(selector()?.getAttribute('aria-controls') ?? '');
    if (!list) throw new Error('the secondary list is not on screen');
    fireEvent.click(within(list).getByRole('option', { name: option }));
  };
  const isLeftUnchanged = () => {
    expect(changeButton()).toBeInTheDocument();
    expect(shownPanel()).toEqual(panel);
  };

  it('closes on Escape, hands the focus back and changes nothing', () => {
    setUp();
    fireEvent.keyDown(focused(), { key: 'Escape' });
    isLeftUnchanged();
    expect(changeButton()).toHaveFocus();
  });

  it('closes its list on the first Escape and itself on the second', () => {
    setUp();
    fireEvent.keyDown(focused(), { key: 'Enter' });
    expect(focused()).toHaveAccessibleName('Search Secondary');
    fireEvent.keyDown(focused(), { key: 'Escape' });
    expect(selector()).toBeInTheDocument();
    fireEvent.keyDown(focused(), { key: 'Escape' });
    isLeftUnchanged();
  });

  it('closes when the page is clicked elsewhere and changes nothing', async () => {
    setUp();
    focused().blur();
    await waitFor(() => isLeftUnchanged());
  });

  it('closes when a new one is started but nothing is typed', () => {
    setUp();
    choose(/New secondary/);
    fireEvent.keyDown(focused(), { key: 'Enter' });
    isLeftUnchanged();
  });

  it('still takes another secondary', () => {
    setUp();
    choose(/SA-APC/);
    expect(shownPanel().markers[0].secondary?.materialId).toBe('sa-apc');
    expect(selector()).not.toBeInTheDocument();
  });
});

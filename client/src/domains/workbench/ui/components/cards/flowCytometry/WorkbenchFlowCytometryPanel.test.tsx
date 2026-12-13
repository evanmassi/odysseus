import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { produce } from 'immer';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { BUILT_IN_CYTOMETERS } from '../../../../utils/flowCytometry/cytometerCatalog';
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

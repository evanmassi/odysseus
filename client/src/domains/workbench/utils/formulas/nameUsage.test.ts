import { produce } from 'immer';

import everyCardSample from '../protocolFile/fixtures/everyCard.json';
import { readProtocolFile } from '../protocolFile/protocolFile';

import { calculateBoard } from './boardCalculation';
import { collectBoardNames } from './boardNames';
import { nameUsage, usageSummary } from './nameUsage';
import { MOI_NOTATION } from './quantities';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const sample = readProtocolFile(JSON.stringify(everyCardSample));

const summaryOf = (protocol: Protocol, id: string) => {
  const usage = nameUsage(protocol, calculateBoard(collectBoardNames(protocol)), [id]).get(id);
  return usage ? usageSummary(usage) : '';
};

const material = (id: string, name: string, type: string): MaterialItem => ({
  id,
  group: 'ab',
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

describe('where a value is used', () => {
  it('counts a dilution that starts from it, even when no calculation reads it', () => {
    const quoted = produce(sample, draft => {
      draft.values.items.push({ id: 'value-moi', name: 'Top MOI', value: '10', unit: '' });
      draft.series['series-moi'] = {
        top: '{Top MOI|value-moi}',
        unit: MOI_NOTATION,
        dilutionFactor: '2',
      };
    });
    expect(summaryOf(quoted, 'value-moi')).toBe('1 dilution');
  });

  it('counts a dilution beside the calculations it feeds', () => {
    const quoted = produce(sample, draft => {
      draft.values.items.push({ id: 'value-top', name: 'Drug X top', value: '30', unit: 'µM' });
      const series = draft.series['series-factor'];
      if ('top' in series) series.top = '{Drug X top|value-top}';
    });
    expect(summaryOf(quoted, 'value-top')).toBe('1 calculation · 1 dilution');
  });
});

describe('where a material is used', () => {
  const withFlowExtras = produce(sample, draft => {
    draft.materials.items.push(
      material('mat-sa', 'SA-PE', 'Secondary reagent'),
      material('mat-buffer', 'Stain buffer', 'Buffer')
    );
    const [panel] = draft.flowCytometryPanels;
    panel.markers[1].secondary = { materialId: 'mat-sa', staining: 'Secondary' };
    panel.buffer = 'mat-buffer';
  });

  it('counts the reagents a stain adds', () => {
    expect(summaryOf(withFlowExtras, 'mat-fc')).toBe('Stain: Full stain · 2 calculations');
  });

  it('names its detectors across panels', () => {
    const twoPanels = produce(withFlowExtras, draft => {
      draft.flowCytometryPanels.push({
        ...draft.flowCytometryPanels[0],
        id: 'second-panel',
        markers: [
          { id: 'marker-cd3-again', materialId: 'mat-cd3', detectorId: 'VL4', staining: 'Surface' },
        ],
        stains: [],
      });
    });
    expect(summaryOf(twoPanels, 'mat-cd3')).toBe('Detectors: VL1, VL4');
  });

  it('counts a secondary on the detector it is read on', () => {
    expect(summaryOf(withFlowExtras, 'mat-sa')).toBe('Detector: BL2');
  });

  it('counts the buffer the mixes are made up in', () => {
    expect(summaryOf(withFlowExtras, 'mat-buffer')).toBe('Buffer: Flow cytometry');
  });

  it('counts its row in Values and its dilution', () => {
    expect(summaryOf(sample, 'mat-drug')).toBe(
      'Plate: 5 wells · 1 calculation · 1 dilution · Values row'
    );
  });

  it('counts the recipe it goes into and the dilution it is the diluent of', () => {
    expect(summaryOf(sample, 'mat-supplement')).toBe('Recipe: Medium A');
    expect(summaryOf(sample, 'mat-medium')).toBe('1 calculation · 1 dilution');
  });

  it('still counts every place once it is set aside', () => {
    const setAside = produce(sample, draft => {
      for (const item of draft.materials.items) if (item.id === 'mat-cd3') item.isSetAside = true;
    });
    expect(summaryOf(setAside, 'mat-cd3')).toBe('Detector: VL1');
  });
});

import { BUILT_IN_CATALOG } from '../fluors/fluorCatalog';
import { materialFromGuess } from '../materials/materialItems';
import { EMPTY_LAB_MEMORY } from '../materials/materialMemory';

import { BUILT_IN_CYTOMETERS } from './cytometerCatalog';
import { panelLayout } from './flowCytometryPanel';
import {
  emptyStain,
  fmoStain,
  fullStain,
  markerColumns,
  singleStains,
  stainBranches,
  stepsInUse,
  stepStain,
  unstainedControl,
} from './flowCytometryStains';

import type { FlowCytometryPanel } from '@odysseus/shared-schemas';

const antibody = (name: string, target: string, conjugate: string) => {
  const item = materialFromGuess(
    { group: 'ab', type: 'Antibody', name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  Object.assign(item.values, { target, conjugate });
  return item;
};

const cd4 = antibody('CD4 BV421', 'CD4', 'BV421');
const cd3 = antibody('CD3 FITC', 'CD3', 'FITC');
const foxp3 = antibody('Foxp3 PE', 'Foxp3', 'PE');

const card: FlowCytometryPanel = {
  id: 'panel',
  title: 'Flow cytometry',
  cytometer: BUILT_IN_CYTOMETERS[0],
  markers: [
    { id: 'foxp3', materialId: foxp3.id, detectorId: 'BL2', staining: 'ICS' },
    { id: 'cd3', materialId: cd3.id, detectorId: 'BL1', staining: 'Surface' },
    { id: 'cd4', materialId: cd4.id, detectorId: 'VL1', staining: 'Surface' },
  ],
  stains: [],
};

const columns = markerColumns(panelLayout(card, [cd4, cd3, foxp3], BUILT_IN_CATALOG));

describe('markerColumns', () => {
  it('lists the panel’s placed markers in laser and detector order', () => {
    expect(columns.map(column => column.label)).toEqual(['CD4 BV421', 'CD3 FITC', 'Foxp3 PE']);
  });
});

describe('stain shortcuts', () => {
  it('ticks every marker for the full stain and none for unstained or an empty stain', () => {
    expect(fullStain(columns)).toMatchObject({
      name: 'Full stain',
      markerIds: ['cd4', 'cd3', 'foxp3'],
    });
    expect(unstainedControl()).toMatchObject({ name: 'Unstained', markerIds: [] });
    expect(emptyStain()).toMatchObject({ name: 'New stain', markerIds: [], plus: [] });
  });

  it('makes one single stain per antibody', () => {
    expect(singleStains(columns).map(stain => [stain.name, stain.markerIds])).toEqual([
      ['Single CD4 BV421', ['cd4']],
      ['Single CD3 FITC', ['cd3']],
      ['Single Foxp3 PE', ['foxp3']],
    ]);
  });

  it('leaves out the picked marker for an FMO', () => {
    expect(fmoStain(columns, 'cd3')).toMatchObject({
      name: 'FMO CD3',
      markerIds: ['cd4', 'foxp3'],
    });
    expect(fmoStain(columns, 'gone')).toBeUndefined();
  });
});

describe('step starts', () => {
  it('offers a start for each staining step in use, holding that step’s markers and named for it', () => {
    expect(stepsInUse(card)).toEqual(['Surface', 'ICS']);
    expect(stepStain(card, 'Surface')).toMatchObject({
      name: 'Surface',
      markerIds: ['cd3', 'cd4'],
    });
  });

  it('puts a marker in a secondary’s step through the secondary', () => {
    const withSecondary: FlowCytometryPanel = {
      ...card,
      markers: [
        ...card.markers,
        {
          id: 'cd19',
          materialId: 'cd19-biotin',
          detectorId: '',
          staining: 'Surface',
          secondary: { materialId: 'sa-pe', staining: 'Secondary' },
        },
      ],
    };
    expect(stepsInUse(withSecondary)).toEqual(['Surface', 'Secondary', 'ICS']);
    expect(stepStain(withSecondary, 'Secondary').markerIds).toEqual(['cd19']);
  });
});

describe('stainBranches', () => {
  it('gives a stain a branch per step it uses, each offering that step’s markers', () => {
    const branches = stainBranches(card, fullStain(columns));
    expect(branches.map(branch => [branch.step, [...branch.rowIds]])).toEqual([
      ['Surface', ['cd3', 'cd4']],
      ['ICS', ['foxp3']],
    ]);
    expect(stainBranches(card, unstainedControl())).toEqual([]);
  });

  it('adds a branch for a step only an added reagent goes in', () => {
    const stain = {
      ...stepStain(card, 'Surface'),
      plus: [{ id: 'fc', materialId: 'fc-block', staining: 'Fc block' }],
    };
    expect(stainBranches(card, stain).map(branch => [branch.step, branch.plus.length])).toEqual([
      ['Fc block', 1],
      ['Surface', 0],
    ]);
  });
});

import { panelMixes } from './flowCytometryMixes';

import type { FlowCytometryPanel, Stain } from '@odysseus/shared-schemas';

const row = (id: string, stain: string) => ({
  id,
  materialId: `m-${id}`,
  detectorId: id,
  staining: stain,
  dilution: '100',
});

const stain = (name: string, rowIds: string[], plus: Stain['plus'] = []): Stain => ({
  id: name,
  name,
  markerIds: rowIds,
  plus,
});

const panel = (stains: Stain[]): FlowCytometryPanel => ({
  id: 'panel',
  title: 'Flow cytometry',
  markers: [row('cd3', 'Surface'), row('cd4', 'surface'), row('foxp3', 'ICS'), row('cd69', '')],
  stains: stains,
});

const summary = (flowCytometryPanel: FlowCytometryPanel) =>
  panelMixes(flowCytometryPanel).stainings.map(({ staining, mixes, stainsWithout }) => ({
    staining,
    mixes: mixes.map(mix => [mix.name, mix.stains.map(entry => entry.name)]),
    without: stainsWithout.map(entry => entry.name),
  }));

describe('panelMixes', () => {
  it('pools stains whose markers in a staining are the same, per staining', () => {
    const flowCytometryPanel = panel([
      stain('Full stain', ['cd3', 'cd4', 'foxp3']),
      stain('FMO Foxp3', ['cd4', 'cd3']),
      stain('FMO CD4', ['cd3', 'foxp3']),
      stain('Unstained', []),
    ]);
    expect(summary(flowCytometryPanel)).toEqual([
      {
        staining: 'Surface',
        mixes: [
          ['Full stain Surface mix', ['Full stain', 'FMO Foxp3']],
          ['FMO CD4 Surface mix', ['FMO CD4']],
        ],
        without: ['Unstained'],
      },
      {
        staining: 'ICS',
        mixes: [['Full stain ICS mix', ['Full stain', 'FMO CD4']]],
        without: ['FMO Foxp3', 'Unstained'],
      },
    ]);
  });

  it('keeps a stain with an extra material apart, and lists markers with no staining', () => {
    const flowCytometryPanel = panel([
      stain('Full stain', ['foxp3']),
      stain('Isotype', [], [{ id: 'p', materialId: 'isotype', staining: 'ICS' }]),
    ]);
    const { stainings, rowsWithoutStaining } = panelMixes(flowCytometryPanel);
    const ics = stainings.find(staining => staining.staining === 'ICS');
    expect(ics?.mixes.map(mix => mix.name)).toEqual(['Full stain ICS mix', 'Isotype ICS mix']);
    expect(rowsWithoutStaining.map(entry => entry.id)).toEqual(['cd69']);
  });

  it('lists a mix’s markers in panel order whatever order they were ticked', () => {
    const [surface] = panelMixes(panel([stain('Full stain', ['cd4', 'cd3'])])).stainings;
    expect(surface.mixes[0].rows.map(entry => entry.id)).toEqual(['cd3', 'cd4']);
  });
});

describe('mix names', () => {
  it('names a mix for its step alone when its stain is named for that step', () => {
    expect(summary(panel([stain('surface', ['cd3', 'cd4'])]))[0].mixes).toEqual([
      ['surface mix', ['surface']],
    ]);
  });
});

describe('mixes with added reagents', () => {
  it('keeps stains apart when an added reagent’s amount differs', () => {
    const fc = (amount: string) => [
      { id: amount, materialId: 'fc', staining: 'Surface', amount, unit: 'µL' },
    ];
    const mixes = summary(panel([stain('A', ['cd3'], fc('5')), stain('B', ['cd3'], fc('10'))]))[0]
      .mixes;
    expect(mixes.map(([, stains]) => stains)).toEqual([['A'], ['B']]);
  });
});

describe('mixes in their own buffer', () => {
  it('keeps stains with the same markers apart when one is made up in another buffer', () => {
    const brilliant = { ...stain('B', ['cd3']), buffers: { surface: 'brilliant' } };
    const flowCytometryPanel = panel([stain('A', ['cd3']), brilliant, stain('C', ['cd3'])]);
    expect(summary(flowCytometryPanel)[0].mixes.map(([, stains]) => stains)).toEqual([
      ['A', 'C'],
      ['B'],
    ]);
  });
});

describe('a secondary in the mixes', () => {
  it('joins its own staining only in the stains that have its primary', () => {
    const flowCytometryPanel = panel([
      stain('Full stain', ['cd3', 'cd19']),
      stain('FMO CD19', ['cd3']),
    ]);
    flowCytometryPanel.markers.push({
      ...row('cd19', 'Surface'),
      secondary: { materialId: 'm-sape', staining: 'Secondary' },
    });
    const secondary = panelMixes(flowCytometryPanel).stainings.find(
      entry => entry.staining === 'Secondary'
    );
    expect(secondary?.mixes.map(mix => mix.stains.map(entry => entry.name))).toEqual([
      ['Full stain'],
    ]);
    expect(secondary?.mixes[0].rows.map(entry => entry.materialId)).toEqual(['m-sape']);
    expect(secondary?.stainsWithout.map(entry => entry.name)).toEqual(['FMO CD19']);
  });
});

import { conjugateConflicts } from './conjugateConflicts';
import { materialFromGuess } from './materialItems';
import { EMPTY_LAB_MEMORY } from './materialMemory';

import type { FlowCytometryPanel, MaterialItem } from '@odysseus/shared-schemas';

const antibody = (name: string, conjugate: string, panel = '', type = 'Antibody') => {
  const item = materialFromGuess(
    { group: 'ab', type, name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );
  item.values['conjugate'] = conjugate;
  item.values['panel'] = panel;
  return item;
};

const flowPanel = (
  title: string,
  markers: Array<MaterialItem | [MaterialItem, MaterialItem]>
): FlowCytometryPanel => ({
  id: title,
  title,
  markers: markers.map((marker, index) => {
    const [primary, secondary] = Array.isArray(marker) ? marker : [marker];
    return {
      id: `${title}-${index}`,
      materialId: primary.id,
      detectorId: '',
      staining: 'Surface',
      ...(secondary && { secondary: { materialId: secondary.id, staining: 'Secondary' } }),
    };
  }),
  stains: [],
});

const cd4 = antibody('CD4', 'BV421');
const cd8 = antibody('CD8', 'Brilliant Violet 421');
const cd3 = antibody('CD3', 'BV421', 'Tube 2');
const cd19 = antibody('CD19', 'Biotin');
const cd20 = antibody('CD20', 'Biotin');
const items = [cd4, cd8, cd3, cd19, cd20];

describe('conjugateConflicts', () => {
  it('flags two antibodies sharing a fluor on the same Flow cytometry panel', () => {
    const conflicts = conjugateConflicts(items, [flowPanel('T cells', [cd4, cd8, cd19, cd20])]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].items.map(item => item.name)).toEqual(['CD4', 'CD8']);
    expect(conflicts[0].panel).toBe('T cells');
  });

  it('leaves a shared fluor alone when the antibodies sit on different panels', () => {
    const panels = [flowPanel('Tube 1', [cd4]), flowPanel('Tube 2', [cd8, cd3])];
    expect(conjugateConflicts(items, panels).map(conflict => conflict.panel)).toEqual(['Tube 2']);
  });

  it('reports nothing for antibodies on no panel, whatever their Panel field says', () => {
    const tubeOne = [antibody('CD4', 'PE', 'Tube 1'), antibody('CD8', 'PE', 'Tube 1')];
    expect(conjugateConflicts([...items, ...tubeOne], [])).toEqual([]);
  });

  it('counts the fluor a secondary brings to the panel', () => {
    const unconjugated = antibody('CD25', '');
    const secondary = antibody('Goat anti-mouse BV421', 'BV421', '', 'Secondary reagent');
    const conflicts = conjugateConflicts(
      [...items, unconjugated, secondary],
      [flowPanel('T cells', [cd4, [unconjugated, secondary]])]
    );
    expect(conflicts.map(conflict => conflict.items.map(item => item.name))).toEqual([
      ['CD4', 'Goat anti-mouse BV421'],
    ]);
  });
});

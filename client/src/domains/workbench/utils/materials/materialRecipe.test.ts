import { addRecipeLine, recipesUsing, removeRecipeEntry } from './materialRecipe';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const material = (id: string, name: string): MaterialItem => ({
  id,
  group: 'chem',
  type: 'Recombinant protein',
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

const PAGE = 'page';

const protocolWith = (items: MaterialItem[]) =>
  ({
    materials: { items, customGroups: [] },
    cards: [{ id: 'materials', type: 'materials', foldedGroups: [] }],
  }) as unknown as Protocol;

const itemsOf = (protocol: Protocol) => protocol.materials.items;

describe('recipes', () => {
  it('adds a typed ingredient, linking a listed material or adding a new one', () => {
    const protocol = protocolWith([material('mix', 'Th17 cocktail'), material('il6', 'IL-6')]);
    addRecipeLine(protocol, 'mix', 'IL-6 20 µg/mL', name => material('new', name), PAGE);
    addRecipeLine(protocol, 'mix', 'IL-23 10 µg/mL', name => material('il23', name), PAGE);
    const [mix] = itemsOf(protocol);
    expect(mix.recipe.map(({ materialId, amount, unit }) => [materialId, amount, unit])).toEqual([
      ['il6', '20', 'µg/mL'],
      ['il23', '10', 'µg/mL'],
    ]);
    expect(itemsOf(protocol).map(item => item.name)).toContain('IL-23');
  });

  it('updates an ingredient typed again instead of listing it twice', () => {
    const protocol = protocolWith([material('mix', 'Th17 cocktail'), material('il6', 'IL-6')]);
    addRecipeLine(protocol, 'mix', 'IL-6 20 µg/mL', name => material('x', name), PAGE);
    addRecipeLine(protocol, 'mix', 'IL-6 40 µg/mL', name => material('x', name), PAGE);
    expect(itemsOf(protocol)[0].recipe.map(entry => entry.amount)).toEqual(['40']);
  });

  it('brings back an ingredient that was set aside, filling only its empty fields', () => {
    const setAside = { ...material('il6', 'IL-6'), isSetAside: true, values: { source: 'Sigma' } };
    const protocol = protocolWith([material('mix', 'Th17 cocktail'), setAside]);
    addRecipeLine(
      protocol,
      'mix',
      'IL-6 20 µg/mL',
      name => ({ ...material('new', name), values: { source: 'PeproTech', catalog: '200-06' } }),
      PAGE
    );
    const [mix, ...others] = itemsOf(protocol);
    expect(others.map(item => [item.id, item.isSetAside, item.values])).toEqual([
      ['il6', false, { source: 'Sigma', catalog: '200-06' }],
    ]);
    expect(mix.recipe.map(entry => entry.materialId)).toEqual(['il6']);
  });

  it('brings the kit back with an ingredient that came in it', () => {
    const kit = { ...material('kit', 'Cytokine kit'), group: 'kits', isSetAside: true };
    const part = { ...material('il6', 'IL-6'), kitId: 'kit' };
    const protocol = protocolWith([material('mix', 'Th17 cocktail'), kit, part]);
    addRecipeLine(protocol, 'mix', 'IL-6 20 µg/mL', name => material('new', name), PAGE);
    expect(itemsOf(protocol).map(item => [item.id, item.isSetAside])).toEqual([
      ['mix', false],
      ['kit', false],
      ['il6', false],
    ]);
  });

  it('takes an ingredient out and lists which recipes use each material', () => {
    const protocol = protocolWith([material('mix', 'Th17 cocktail'), material('il6', 'IL-6')]);
    addRecipeLine(protocol, 'mix', 'IL-6 20 µg/mL', name => material('x', name), PAGE);
    expect(recipesUsing(itemsOf(protocol)).get('il6')).toEqual(['Th17 cocktail']);
    removeRecipeEntry(protocol, 'mix', itemsOf(protocol)[0].recipe[0].id);
    expect(itemsOf(protocol)[0].recipe).toEqual([]);
  });
});

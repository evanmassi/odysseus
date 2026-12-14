import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { blankProtocol } from '../protocolFile/blankProtocol';

import {
  EMPTY_LAB_MEMORY,
  learnFromMaterials,
  learnedFields,
  rememberKind,
  rememberName,
  materialKnowledge,
  toggleStartingField,
} from './labMemory';
import { guessMaterial } from './materialGuesser';
import { materialFromGuess, switchLot } from './materialItems';

import type { LabMemory, MaterialItem, Protocol } from '@odysseus/shared-schemas';

const material = (name: string, group = 'chem', type = 'Chemical'): MaterialItem =>
  materialFromGuess({ group, type, name, values: {}, why: '', source: 'list' }, EMPTY_LAB_MEMORY);

const shelf = {
  key: 'custom-shelf',
  label: 'Shelf',
  kind: 'text' as const,
  scope: 'material' as const,
  unit: '',
  options: [],
};

describe('learnFromMaterials', () => {
  it('remembers named, kept, sorted materials by loose name', () => {
    const kept = material('NaCl');
    kept.values['source'] = 'Sigma';
    const dropped = { ...material('KCl'), isSetAside: true };
    const unsorted = material('Mystery', 'unsorted', 'Other');
    const unnamed = material('  ');
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [kept, dropped, unsorted, unnamed]);
    expect(Object.keys(memory.materials)).toEqual(['nacl']);
    expect(memory.materials['nacl']).toMatchObject({ group: 'chem', values: { source: 'Sigma' } });
  });

  it('does not remember a part while its kit is set aside', () => {
    const kit = { ...material('Annexin V kit', 'kits', 'Assay kit'), isSetAside: true };
    const part = { ...material('Binding buffer', 'media', 'Buffer'), kitId: kit.id };
    expect(learnFromMaterials(EMPTY_LAB_MEMORY, [kit, part])).toBe(EMPTY_LAB_MEMORY);
  });

  it('learns custom fields for the type only while they are shown', () => {
    const shown = { ...material('NaCl'), customFields: [shelf], shownFields: ['custom-shelf'] };
    const hidden = { ...material('KCl'), customFields: [{ ...shelf, key: 'custom-bin' }] };
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [shown, hidden, shown]);
    expect(learnedFields(memory, shown).map(field => field.key)).toEqual(['custom-shelf']);
  });

  it('never remembers cell counts, and keeps a cell material’s donor ID with its lot', () => {
    const pbmc = material('PBMC', 'bio', 'Primary cells');
    Object.assign(pbmc.values, { 'internal-id': 'D4007', viability: '92', volume: '10' });
    pbmc.instances = {
      label: 'Donors',
      shownFields: [],
      customFields: [],
      rows: [
        {
          id: 'd1',
          name: 'D2044',
          values: {
            'internal-id': 'D2044.PBMC',
            'cells-per-vial': '1.00E+8',
            'total-cell-conc': '4.94E+6',
            viability: '92.3',
            volume: '10',
          },
          units: {},
        },
      ],
    };
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [pbmc]);
    expect(memory.materials['pbmc'].values).toEqual({});
    expect(memory.instances['pbmc']).toEqual([
      { name: 'D4007', values: { 'internal-id': 'D4007' }, units: {} },
      {
        name: 'D2044',
        values: { 'internal-id': 'D2044.PBMC', 'cells-per-vial': '1.00E+8' },
        units: {},
      },
    ]);
  });

  it('does not touch the memory it was given', () => {
    learnFromMaterials(EMPTY_LAB_MEMORY, [material('NaCl')]);
    expect(EMPTY_LAB_MEMORY.materials).toEqual({});
  });
});

describe('rememberedKinds', () => {
  const protocolWith = (items: MaterialItem[]): Protocol => {
    const protocol = blankProtocol();
    protocol.materials.items = items;
    return protocol;
  };

  it('prefers what you set by hand over this protocol over earlier protocols', () => {
    let memory = learnFromMaterials(EMPTY_LAB_MEMORY, [material('PBS', 'chem', 'Solvent')]);
    const protocol = protocolWith([material('PBS', 'media', 'Buffer')]);
    expect(materialKnowledge(memory, protocol).knownTypes.get('pbs')).toMatchObject({
      type: 'Buffer',
      why: 'already in this protocol',
    });
    memory = rememberKind(memory, 'PBS', 'media', 'Stock solution');
    expect(materialKnowledge(memory, protocol).knownTypes.get('pbs')).toEqual({
      group: 'media',
      type: 'Stock solution',
    });
  });

  it('lets the guesser decide a type you never set, even for a name seen before', () => {
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [
      material('IPD-IMGT/HLA database', 'chem', 'Enzyme'),
    ]);
    const knowledge = materialKnowledge(memory, protocolWith([]));
    expect(knowledge.knownTypes.has(normalizeMaterialKey('IPD-IMGT/HLA database'))).toBe(false);
  });

  it('ignores blank names when remembering a type', () => {
    expect(rememberKind(EMPTY_LAB_MEMORY, ' ', 'chem', 'Chemical')).toBe(EMPTY_LAB_MEMORY);
  });
});

describe('recalling a remembered material', () => {
  const antibody = (values: Record<string, string>) =>
    materialFromGuess(
      { group: 'ab', type: 'Antibody', name: 'hCD3', values, why: '', source: 'list' },
      EMPTY_LAB_MEMORY
    );
  const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [
    antibody({ source: 'Miltenyi', clone: 'OKT3', rrid: 'AB_1036144', catalog: 'N/A' }),
  ]);
  const recalled = (values: Record<string, string>) =>
    materialFromGuess(
      { group: 'ab', type: 'Antibody', name: 'hCD3', values, why: '', source: 'list' },
      memory
    ).values;

  it('fills a blank detail when nothing contradicts the remembered product', () => {
    expect(recalled({})).toMatchObject({ source: 'Miltenyi', rrid: 'AB_1036144' });
  });

  it('fills nothing into a different product of the same name', () => {
    expect(recalled({ source: 'Abcam', clone: 'CD3-12' })['rrid']).toBeUndefined();
  });

  it('never fills in an N/A', () => {
    expect(recalled({})['catalog']).toBeUndefined();
  });

  const onShelf = (item: MaterialItem): MaterialItem => ({
    ...item,
    customFields: [...item.customFields, shelf],
    shownFields: [...item.shownFields, shelf.key],
    values: { ...item.values, [shelf.key]: 'Freezer 2' },
  });

  it('offers a column you made but never shows it by itself', () => {
    const seen = learnFromMaterials(EMPTY_LAB_MEMORY, [onShelf(antibody({ clone: 'OKT3' }))]);
    const item = materialFromGuess(
      { group: 'ab', type: 'Antibody', name: 'hCD3', values: {}, why: '', source: 'list' },
      seen
    );
    expect(item.values).toEqual({ clone: 'OKT3' });
    expect(item.customFields).toEqual([]);
    expect(item.shownFields).not.toContain(shelf.key);
    expect(learnedFields(seen, item)).toEqual([shelf]);
  });

  it('starts a pinned column you made empty', () => {
    const seen = learnFromMaterials(EMPTY_LAB_MEMORY, [onShelf(antibody({ clone: 'OKT3' }))]);
    const pinned = toggleStartingField(seen, 'startingFields', 'ab', shelf.key, ['clone']);
    const item = materialFromGuess(
      { group: 'ab', type: 'Antibody', name: 'hCD3', values: {}, why: '', source: 'list' },
      pinned
    );
    expect(item.shownFields).toContain(shelf.key);
    expect(item.values).toEqual({ clone: 'OKT3' });
  });

  it('brings back a known field the type lacks, with its value', () => {
    const flowJo = (values: Record<string, string>, from: LabMemory) =>
      materialFromGuess(
        {
          group: 'soft',
          type: 'Analysis software',
          name: 'FlowJo',
          values,
          why: '',
          source: 'list',
        },
        from
      );
    const seen = learnFromMaterials(EMPTY_LAB_MEMORY, [
      flowJo({ rrid: 'SCR_008520' }, EMPTY_LAB_MEMORY),
    ]);
    const item = flowJo({}, seen);
    expect(item.values['rrid']).toBe('SCR_008520');
    expect(item.customFields.map(field => field.key)).toEqual(['rrid']);
    expect(item.shownFields).toContain('rrid');
  });
});

describe('rememberName', () => {
  it('gives a name you edited back the next time the same thing is typed', () => {
    const memory = rememberName(EMPTY_LAB_MEMORY, 'CD4 BV421', 'CD4 BV421 Tregs');
    const knowledge = materialKnowledge(memory, {
      materials: blankProtocol().materials,
      fluors: [],
    });
    expect(guessMaterial('CD4 BV421 RPA-T4', knowledge).name).toBe('CD4 BV421 Tregs');
    expect(guessMaterial('CD8 FITC', knowledge).name).toBe('CD8 FITC');
  });

  it('keeps a change of capitals and ignores an unchanged or emptied name', () => {
    expect(rememberName(EMPTY_LAB_MEMORY, 'zombie nir', 'Zombie NIR').names).toEqual({
      zombienir: 'Zombie NIR',
    });
    expect(rememberName(EMPTY_LAB_MEMORY, 'DMSO', 'DMSO')).toBe(EMPTY_LAB_MEMORY);
    expect(rememberName(EMPTY_LAB_MEMORY, 'DMSO', '  ')).toBe(EMPTY_LAB_MEMORY);
  });
});

describe('what lab memory keeps', () => {
  const cd4 = () => {
    const item = material('CD4', 'ab', 'Antibody');
    Object.assign(item.values, {
      clone: 'RPA-T4',
      lot: 'B123',
      expires: '2027-01-01',
      'stock-concentration': '200',
      amount: '200',
    });
    item.units['stock-concentration'] = 'µg/mL';
    return item;
  };

  it('keeps what a material is by name, its lot facts by lot, and nothing of this run', () => {
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [cd4()]);
    expect(memory.materials['cd4'].values).toEqual({ clone: 'RPA-T4' });
    expect(memory.instances['cd4']).toEqual([
      {
        name: 'B123',
        values: { lot: 'B123', expires: '2027-01-01', 'stock-concentration': '200' },
        units: { 'stock-concentration': 'µg/mL' },
      },
    ]);
  });

  it('gives a new material what it is, and its lot facts only when that lot is entered', () => {
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [cd4()]);
    const plain = materialFromGuess(
      { group: 'ab', type: 'Antibody', name: 'CD4', values: {}, why: '', source: 'list' },
      memory
    );
    expect(plain.values).toEqual({ clone: 'RPA-T4' });
    const sameLot = materialFromGuess(
      {
        group: 'ab',
        type: 'Antibody',
        name: 'CD4',
        values: { lot: 'B123' },
        why: '',
        source: 'list',
      },
      memory
    );
    expect(sameLot.values['stock-concentration']).toBe('200');
    expect(sameLot.units['stock-concentration']).toBe('µg/mL');
  });

  it('never takes a placeholder like "N/A" for a lot', () => {
    const noLot = cd4();
    noLot.values['lot'] = 'N/A';
    expect(learnFromMaterials(EMPTY_LAB_MEMORY, [noLot]).instances['cd4'] ?? []).toEqual([]);
    const rememberedNoLot = {
      ...EMPTY_LAB_MEMORY,
      instances: {
        cd4: [{ name: 'N/A', values: { lot: 'N/A', 'stock-concentration': '200' }, units: {} }],
      },
    };
    const typedNoLot = materialFromGuess(
      {
        group: 'ab',
        type: 'Antibody',
        name: 'CD4',
        values: { lot: 'N/A' },
        why: '',
        source: 'list',
      },
      rememberedNoLot
    );
    expect(typedNoLot.values['stock-concentration']).toBeUndefined();
  });

  it('swaps a lot’s facts when another lot is entered, and leaves a first lot alone', () => {
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [cd4()]);
    const item = cd4();
    item.values['lot'] = 'C9';
    switchLot(item, memory, 'lot', 'B123');
    expect(item.values).toEqual({ clone: 'RPA-T4', lot: 'C9', amount: '200' });
    item.values['lot'] = 'B123';
    switchLot(item, memory, 'lot', 'C9');
    expect(item.values['expires']).toBe('2027-01-01');
    const fresh = material('CD8', 'ab', 'Antibody');
    Object.assign(fresh.values, { lot: 'X1', expires: '2028-01-01' });
    switchLot(fresh, memory, 'lot', '');
    expect(fresh.values).toEqual({ lot: 'X1', expires: '2028-01-01' });
  });

  it('keeps a donor material’s Source with its lot, and a cell line’s with its name', () => {
    const pbmc = material('PBMC', 'bio', 'Primary cells');
    Object.assign(pbmc.values, { source: 'STEMCELL', catalog: '70025', lot: '4007' });
    const raji = material('Raji', 'bio', 'Cell line');
    Object.assign(raji.values, { source: 'ATCC', catalog: 'CCL-86', lot: '7' });
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, [pbmc, raji]);
    expect(memory.materials['pbmc'].values).toEqual({});
    expect(memory.instances['pbmc'][0].values).toEqual({
      source: 'STEMCELL',
      catalog: '70025',
      lot: '4007',
    });
    expect(memory.materials['raji'].values).toEqual({ source: 'ATCC', catalog: 'CCL-86' });
  });

  it('keeps one entry per lot, found by its lot or either ID', () => {
    const pbmc = material('PBMC', 'bio', 'Primary cells');
    Object.assign(pbmc.values, { 'internal-id': 'D4007', collected: '2026-01-02' });
    let memory = learnFromMaterials(EMPTY_LAB_MEMORY, [pbmc]);
    pbmc.values['lot'] = '4007';
    memory = learnFromMaterials(memory, [pbmc]);
    expect(memory.instances['pbmc']).toEqual([
      {
        name: '4007',
        values: { 'internal-id': 'D4007', collected: '2026-01-02', lot: '4007' },
        units: {},
      },
    ]);
  });
});

describe('toggleStartingField', () => {
  it('unpins from the current list, then pins back at the end', () => {
    const current = ['source', 'catalog', 'lot', 'isotype'];
    const unpinned = toggleStartingField(EMPTY_LAB_MEMORY, 'startingFields', 'ab', 'lot', current);
    expect(unpinned.startingFields).toEqual({ ab: ['source', 'catalog', 'isotype'] });
    const repinned = toggleStartingField(
      unpinned,
      'startingFields',
      'ab',
      'lot',
      unpinned.startingFields['ab']
    );
    expect(repinned.startingFields['ab']).toEqual(['source', 'catalog', 'isotype', 'lot']);
  });
});

import { canListInstances, instanceListOf, oneOfList } from './instanceLists';

const listOf = (group: string, type: string, values: Record<string, string> = {}) =>
  instanceListOf({ group, type, values });
const keysOf = (fields: readonly { key: string }[]) => fields.map(field => field.key);

describe('the list of specific ones a material keeps', () => {
  it('is named for what the material is', () => {
    expect(
      [
        listOf('bio', 'Primary cells'),
        listOf('bio', 'Body fluid'),
        listOf('bio', 'Tissue', { species: 'Human' }),
        listOf('bio', 'Tissue', { species: 'Mouse' }),
        listOf('bio', 'Organism'),
        listOf('bio', 'Cell line'),
        listOf('bio', 'Microbial strain'),
        listOf('bio', 'Virus or vector'),
        listOf('mol', 'Plasmid'),
        listOf('bio', 'Nucleic acid sample'),
        listOf('ab', 'Antibody'),
        listOf('supplies', 'Plate'),
        listOf('unsorted', ''),
      ].map(list => list.label)
    ).toEqual([
      'Donors',
      'Donors',
      'Donors',
      'Animals',
      'Animals',
      'Clones',
      'Stocks',
      'Batches',
      'Batches',
      'Samples',
      'Lots',
      'Lots',
      'Lots',
    ]);
  });

  it('starts donors with the fields they always had, thawed from vials', () => {
    const donors = listOf('bio', 'Primary cells');
    expect(donors.starting).toEqual([
      'internal-id',
      'source-id',
      'source',
      'lot-vial',
      'cells-per-vial',
      'total-cell-conc',
      'viability',
      'live-cell-conc',
      'volume',
      'total-cells',
      'live-cells',
    ]);
    expect(donors.isThawedFromVials).toBe(true);
  });

  it('leaves the Lot field off a Lots list, since each row is named by its lot', () => {
    const lots = listOf('ab', 'Antibody');
    expect(keysOf(lots.fields)).not.toContain('lot');
    expect(lots.starting).toEqual(['stock-concentration', 'expires']);
    expect(lots.isNamedByLot).toBe(true);
  });

  it('gives a cell line’s clones their own fields and the cell counts, but no reagent fields', () => {
    const clones = listOf('bio', 'Cell line');
    expect(keysOf(clones.fields)).toEqual(
      expect.arrayContaining([
        'passage',
        'authentication-date',
        'mycoplasma-test-date',
        'lot-vial',
        'cells-per-vial',
        'viability',
      ])
    );
    const reagentFields = ['lot', 'expires', 'stock-concentration'];
    expect(keysOf(clones.fields).filter(key => reagentFields.includes(key))).toEqual([]);
    expect(clones.starting).toEqual(['passage', 'authentication-date', 'mycoplasma-test-date']);
    expect(clones.isThawedFromVials).toBe(false);
  });

  it('starts a virus’s batches with its titer and when and by whom it was made', () => {
    expect(listOf('bio', 'Virus or vector').starting).toEqual([
      'titer-per-ml',
      'made-on',
      'made-by',
    ]);
  });

  it('keeps no list for equipment or software', () => {
    expect(['equip', 'soft', 'bio', 'supplies'].map(group => canListInstances({ group }))).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });
});

describe('one of a list', () => {
  it('is the list’s name made singular, so a renamed list reads right too', () => {
    const labels = ['Donors', 'Batches', 'Lots', 'Clones', 'Animals', 'Samples', 'Patients'];
    const tricky = ['Boxes', 'Bodies', 'HLA types', 'Series', 'Species', 'Viruses', 'Mice'];
    expect([...labels, ...tricky].map(oneOfList)).toEqual([
      'donor',
      'batch',
      'lot',
      'clone',
      'animal',
      'sample',
      'patient',
      'box',
      'body',
      'HLA type',
      'series',
      'species',
      'virus',
      'mouse',
    ]);
  });
});

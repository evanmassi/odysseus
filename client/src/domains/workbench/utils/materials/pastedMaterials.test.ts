import { guessMaterial, type MaterialKnowledge } from './materialGuesser';
import { splitPastedMaterials } from './pastedMaterials';

const nothingRemembered: MaterialKnowledge = { knownTypes: new Map(), fluors: [] };

describe('splitPastedMaterials', () => {
  it('strips bullets and numbering and skips blank lines', () => {
    const pasted = '- DMEM\r\n• 10% FBS\r\n\r\n2) pen/strep\n10. FlowJo\n  PBS  ';
    expect(splitPastedMaterials(pasted).map(row => row.text)).toEqual([
      'DMEM',
      '10% FBS',
      'pen/strep',
      'FlowJo',
      'PBS',
    ]);
  });

  it('reads a key resources table with headings and tab columns', () => {
    const table = [
      'REAGENT or RESOURCE\tSOURCE\tIDENTIFIER',
      'Antibodies',
      'CD4 BV421\tBioLegend\tCat# 300532; RRID:AB_2562598',
      'Software and algorithms:',
      'FlowJo v10\tBD\t',
      'Experimental models: Cell lines',
      'HEK293T\tATCC\tCRL-3216',
    ].join('\n');
    expect(splitPastedMaterials(table)).toEqual([
      {
        text: 'CD4 BV421',
        context: {
          groupHint: 'ab',
          vendor: 'BioLegend',
          identifier: 'Cat# 300532; RRID:AB_2562598',
        },
      },
      { text: 'FlowJo v10', context: { groupHint: 'soft', typeHint: 'Software', vendor: 'BD' } },
      {
        text: 'HEK293T',
        context: {
          groupHint: 'bio',
          typeHint: 'Cell line',
          vendor: 'ATCC',
          identifier: 'CRL-3216',
        },
      },
    ]);
  });

  it('feeds rows to guessMaterial the way the paste handler does', () => {
    const [row] = splitPastedMaterials('Other\nmystery thing\tSomeone');
    expect(guessMaterial(row.text, nothingRemembered, row.context)).toMatchObject({
      group: 'supplies',
      type: 'Other',
      values: { source: 'Someone' },
    });
  });
});

describe('pasted column headers', () => {
  const guessed = (pasted: string) =>
    splitPastedMaterials(pasted).map(row =>
      guessMaterial(row.text, nothingRemembered, row.context)
    );

  it('reads a spreadsheet by its headers, whatever their order, and never adds the header row', () => {
    const sheet = 'Item\tCatalog #\tVendor\tLot\tQty\nRPMI 1640\t11875093\tGibco\t2468013\t6';
    const [rpmi, ...rest] = guessed(sheet);
    expect(rest).toEqual([]);
    expect(rpmi).toMatchObject({
      name: 'RPMI 1640',
      type: 'Medium',
      values: { source: 'Gibco', catalog: '11875093', lot: '2468013' },
    });
  });

  it('takes the name from a description column when the catalog number comes first', () => {
    const sheet = 'Catalog #\tDescription\tVendor\n300554\tCD4 BV421\tBioLegend';
    expect(guessed(sheet)).toEqual([
      expect.objectContaining({
        name: 'CD4 BV421',
        type: 'Antibody',
        values: expect.objectContaining({ catalog: '300554', source: 'BioLegend' }),
      }),
    ]);
  });

  it('fills any column whose header names a field of the guessed type', () => {
    const sheet = 'Name\tClone\tHost species\tPrice\nCD4 BV421\tRPA-T4\tMouse\t$350';
    const [antibody] = guessed(sheet);
    expect(antibody.values).toMatchObject({ clone: 'RPA-T4', 'host-species': 'Mouse' });
    expect(Object.values(antibody.values)).not.toContain('$350');
  });

  it('names an antibody with its pasted conjugate, as if it were typed', () => {
    const sheet = [
      'Name\tConjugate\tClone',
      'CD4\tBV421\tRPA-T4',
      'CD4\tPE\tRPA-T4',
      'CD8 APC\tAPC\tSK1',
    ].join('\n');
    expect(guessed(sheet).map(guess => guess.name)).toEqual(['CD4 BV421', 'CD4 PE', 'CD8 APC']);
    expect(guessed(sheet)[0].values).toMatchObject({
      conjugate: 'BV421',
      laser: 'Violet 405',
      clone: 'RPA-T4',
    });
  });

  it('leaves N/A and dash cells blank', () => {
    expect(splitPastedMaterials('2D3 Jurkat\tN/A\t—\nK562\tATCC\tN/A')).toEqual([
      { text: '2D3 Jurkat', context: {} },
      { text: 'K562', context: { vendor: 'ATCC' } },
    ]);
  });

  it('joins a wrapped link line to the row above instead of adding it', () => {
    const table = [
      'TCR repertoire data from patient SR5\tMazouz et al.\timmuneACCESS: Mazouz_2021',
      'https://clients.adaptivebiotech.com/pub/mazouz-2021-ji (https://doi.org/10.21417/SM2021JI)',
      'IMGT/GENE-DB\tGiudicelli et al.\thttps://www.imgt.org/genedb/',
    ].join('\n');
    const rows = splitPastedMaterials(table);
    expect(rows.map(row => row.text)).toEqual([
      'TCR repertoire data from patient SR5',
      'IMGT/GENE-DB',
    ]);
    expect(rows[0].context.identifier).toContain('adaptivebiotech.com');
  });

  it('takes the type from a precise table heading when the words alone say otherwise', () => {
    const table = [
      'Deposited data',
      'IPD-IMGT/HLA database\tBarker et al.\thttps://www.ebi.ac.uk/ipd/imgt/hla/',
      'Software and algorithms',
      'Assay Analyzer\tBerkeley Lights\tN/A',
      'OptiType\tSzolek et al.\tgithub.com/FRED-2/OptiType',
      'Experimental models: Cell lines',
      'A549.eGFP.ffLuc\tA kind gift\tN/A',
      'Chemicals, peptides, and recombinant proteins',
      'PE streptavidin\tBiolegend\t405203',
    ].join('\n');
    expect(guessed(table).map(guess => guess.type)).toEqual([
      'Dataset',
      'Software',
      'Software',
      'Cell line',
      'Secondary reagent',
    ]);
  });

  it('keeps columns in place when a cell is empty', () => {
    const sheet = 'Name\tConjugate\tVendor\tCatalog #\nAnti-human CD3\t\tMiltenyi\t130-093-387';
    expect(splitPastedMaterials(sheet)).toEqual([
      {
        text: 'Anti-human CD3',
        context: { vendor: 'Miltenyi', identifier: 'Cat# 130-093-387' },
      },
    ]);
  });

  it('reads an RRID column without its prefix', () => {
    const [row] = splitPastedMaterials('Reagent\tSupplier\tRRID\nHEK293T\tATCC\tCVCL_0063');
    expect(row.context).toEqual({ vendor: 'ATCC', identifier: 'RRID: CVCL_0063' });
  });

  it('keeps reading columns by position when there is no header row', () => {
    expect(splitPastedMaterials('PBS\tGibco\t10010023')).toEqual([
      { text: 'PBS', context: { vendor: 'Gibco', identifier: '10010023' } },
    ]);
  });

  it('keeps a pasted conjugate whose letters only sit inside a word of the name', () => {
    const sheet = 'Name\tConjugate\nPerforin\tPE\nCD8-APC\tAPC';
    expect(splitPastedMaterials(sheet).map(row => row.text)).toEqual(['Perforin PE', 'CD8-APC']);
  });

  it('keeps columns in place without a header row when a cell is empty', () => {
    expect(splitPastedMaterials('Anti-human CD3\t\t130-093-387')).toEqual([
      { text: 'Anti-human CD3', context: { identifier: '130-093-387' } },
    ]);
  });

  it('reads a spreadsheet cell holding line breaks or quotes as one cell', () => {
    const sheet = [
      'Name\tVendor',
      '"CD4\nBV421"\tBioLegend',
      '"6"" dish"\t"Corning\nLife Sciences"',
      'DMSO\tSigma',
    ].join('\r\n');
    expect(splitPastedMaterials(sheet)).toEqual([
      { text: 'CD4 BV421', context: { vendor: 'BioLegend' } },
      { text: '6" dish', context: { vendor: 'Corning Life Sciences' } },
      { text: 'DMSO', context: { vendor: 'Sigma' } },
    ]);
  });

  it('leaves quotes alone when they do not wrap a whole cell', () => {
    expect(splitPastedMaterials('"Complete" RPMI\tGibco\nDMSO').map(row => row.text)).toEqual([
      '"Complete" RPMI',
      'DMSO',
    ]);
  });

  it('reads a line with no columns under a header as a name', () => {
    const sheet = 'Catalog #\tDescription\tVendor\n300554\tCD4 BV421\tBioLegend\nDMSO';
    expect(splitPastedMaterials(sheet).map(row => row.text)).toEqual(['CD4 BV421', 'DMSO']);
  });

  it('takes the name from any heading with a name word in it, not from the quantities', () => {
    const sheet = 'Catalog #\tVendor\tQty\tItem description\n300554\tBioLegend\t5\tCD4 BV421';
    expect(splitPastedMaterials(sheet).map(row => row.text)).toEqual(['CD4 BV421']);
  });

  it('reads a heading like "Vendor name" as that column, not as the name', () => {
    const sheet = 'Vendor name\tAntibody name\tQty\nBioLegend\tCD4 BV421\t2';
    expect(splitPastedMaterials(sheet)).toEqual([
      expect.objectContaining({
        text: 'CD4 BV421',
        context: expect.objectContaining({ vendor: 'BioLegend' }),
      }),
    ]);
  });

  it('never names a material after a column holding only numbers', () => {
    const sheet = 'Catalog #\tVendor\tQty\tPrice\tOrdered\n300554\tBioLegend\t5\t350.00\tCD4 BV421';
    expect(splitPastedMaterials(sheet).map(row => row.text)).toEqual(['CD4 BV421']);
  });
});

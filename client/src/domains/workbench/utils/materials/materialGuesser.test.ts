import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { EMPTY_LAB_MEMORY } from './labMemory';
import { RECIPE_FIELD } from './materialCatalog';
import {
  VENDOR_NAMES,
  findFluorName,
  guessMaterial,
  isNonFluorConjugate,
  type MaterialGuess,
  type MaterialKnowledge,
} from './materialGuesser';
import { materialFromGuess } from './materialItems';
import { CYTOKINE_LEXICON, MATERIAL_LEXICON, TARGET_LEXICON } from './materialLexicon';

const nothingRemembered: MaterialKnowledge = { knownTypes: new Map(), fluors: [] };
const guess = (text: string): MaterialGuess => guessMaterial(text, nothingRemembered);

describe('normalizeMaterialKey', () => {
  it('folds case, Greek letters and the micro sign into a bare alphanumeric key', () => {
    expect(normalizeMaterialKey('IFN-γ')).toBe('ifng');
    expect(normalizeMaterialKey('TCRαβ')).toBe('tcrab');
    expect(normalizeMaterialKey('NF-κB')).toBe('nfkb');
    expect(normalizeMaterialKey('10 µg/mL')).toBe('10ugml');
    expect(normalizeMaterialKey('5 μM')).toBe('5um');
    expect(normalizeMaterialKey('CD45.2 (Ly5.1)')).toBe('cd452ly51');
  });

  it('returns an empty key for punctuation only', () => {
    expect(normalizeMaterialKey(' - / ')).toBe('');
  });
});

describe('the built-in lists', () => {
  it.each([
    ['materials', MATERIAL_LEXICON.map(entry => entry.names).join('|')],
    ['targets', TARGET_LEXICON],
    ['cytokines', CYTOKINE_LEXICON],
  ])('name each of the %s once, however it is spelled', (_list, names) => {
    const keys = names.split('|').map(normalizeMaterialKey);
    expect(keys.filter((key, at) => keys.indexOf(key) !== at)).toEqual([]);
  });
});

describe('a tidy name', () => {
  it('names an antibody for its target and conjugate, reactivity as a prefix', () => {
    expect(guess('CD4 BV421 RPA-T4').name).toBe('CD4 BV421');
    expect(guess('anti-human CD3 FITC UCHT1').name).toBe('hCD3 FITC');
    expect(guess('cd8 pe').name).toBe('CD8 PE');
  });

  it('takes the listed spelling of a known name and keeps anything else as typed', () => {
    expect(guess('zombie nir').name).toBe('Zombie NIR');
    expect(guess('hela').name).toBe('HeLa');
    expect(guess('my odd reagent').name).toBe('my odd reagent');
  });

  it('moves a vehicle out of the name and capitalizes a listed lowercase name', () => {
    expect(guess('dasatinib 10 mM in DMSO')).toMatchObject({
      type: 'Drug or inhibitor',
      name: 'Dasatinib',
      values: { vehicle: 'DMSO' },
      amount: { value: '10', unit: 'mM' },
    });
    expect(guess('pen/strep').name).toBe('Pen/strep');
    expect(guess('dasatinib in 10mM dmso')).toMatchObject({
      name: 'Dasatinib',
      values: { vehicle: 'DMSO' },
      amount: { value: '10', unit: 'mM' },
    });
  });

  it('never leaves an empty value behind for a name with no vendor or brand', () => {
    for (const text of ['pen/strep', 'my odd reagent', 'CD4 BV421']) {
      expect(Object.values(guess(text).values).every(value => typeof value === 'string')).toBe(
        true
      );
    }
  });
});

describe('guessMaterial antibodies and labels', () => {
  it('reads a marker, fluor and clone as an antibody', () => {
    expect(guess('CD4 BV421 clone RPA-T4')).toEqual({
      group: 'ab',
      type: 'Antibody',
      name: 'CD4 BV421',
      values: {
        target: 'CD4',
        clone: 'RPA-T4',
        'host-species': 'Mouse',
        isotype: 'IgG1, κ',
        reactivity: 'Human',
        conjugate: 'BV421',
        laser: 'Violet 405',
      },
      why: 'BV421 is a fluor',
      source: 'list',
    });
  });

  it('reads 10x as the 10x Genomics brand, not a 10X strength, but still reads 10X PBS', () => {
    const kit = guess('10x Chromium Single Cell Chip A Kit');
    expect(kit.name).toBe('10x Chromium Single Cell Chip A Kit');
    expect(kit.values['stock-concentration']).toBeUndefined();
    expect(guess('PBS 10X').values['strength']).toBe('10×');
  });

  it('keeps a lot number typed in the name or given in an identifier column', () => {
    expect(guess('RPMI 1640 Gibco 11875093 Lot 2468013')).toMatchObject({
      name: 'RPMI 1640',
      values: { source: 'Gibco', catalog: '11875093', lot: '2468013' },
    });
    expect(guessMaterial('FBS', nothingRemembered, { identifier: 'Lot AB123' }).values).toEqual(
      expect.objectContaining({ lot: 'AB123' })
    );
    expect(
      guessMaterial('FBS', nothingRemembered, { identifier: 'Lot AB123' }).values['catalog']
    ).toBeUndefined();
  });

  it('lifts the vendor and catalog number out of the name', () => {
    expect(guess('anti-mouse CD8a PE-Cy7 (53-6.7) BioLegend 100722')).toEqual({
      group: 'ab',
      type: 'Antibody',
      name: 'mCD8a PE-Cy7',
      values: {
        source: 'BioLegend',
        catalog: '100722',
        target: 'CD8a',
        clone: '53-6.7',
        'host-species': 'Rat',
        isotype: 'IgG2a, κ',
        reactivity: 'Mouse',
        conjugate: 'PE-Cy7',
        laser: 'Yellow-green 561',
      },
      why: 'PE-Cy7 is a fluor',
      source: 'list',
    });
  });

  it('recognizes a secondary by its anti-species isotype', () => {
    expect(guess('Goat anti-Rabbit IgG (H+L) Alexa Fluor 488 cross-adsorbed')).toMatchObject({
      type: 'Secondary reagent',
      values: {
        'host-species': 'Goat',
        'target-species-and-isotype': 'Rabbit IgG',
        conjugate: 'Alexa Fluor 488',
        'cross-adsorbed': 'Yes',
      },
      why: '"anti-Rabbit IgG" marks a secondary',
    });
  });

  it('reads an isotype control with its light chain', () => {
    expect(guess('Mouse IgG1, κ Isotype Ctrl APC')).toMatchObject({
      type: 'Isotype control',
      values: { isotype: 'IgG1, κ', 'host-species': 'Mouse', conjugate: 'APC' },
    });
  });

  it('files a known viability dye with its laser and dilution', () => {
    expect(guess('Zombie Aqua 1:500')).toEqual({
      group: 'ab',
      type: 'Dye',
      name: 'Zombie Aqua',
      values: { target: 'Viability', fixable: 'Yes', laser: 'Violet 405', source: 'BioLegend' },
      amount: { value: '500', unit: '1:N' },
      why: 'Zombie Aqua: known viability dye',
      source: 'list',
    });
  });

  it('keeps a streptavidin conjugate as a secondary reagent', () => {
    expect(guess('Streptavidin-HRP')).toMatchObject({
      group: 'ab',
      type: 'Secondary reagent',
      values: { conjugate: 'HRP' },
      why: 'Streptavidin HRP: known secondary reagent',
    });
  });

  it('files a therapeutic antibody with the antibodies', () => {
    expect(guess('pembrolizumab')).toMatchObject({
      group: 'ab',
      type: 'Antibody',
      why: 'pembrolizumab is a therapeutic antibody',
      source: 'none',
    });
  });
});

describe('guessMaterial reagents and media', () => {
  it('reads a species-prefixed cytokine as a recombinant protein with its amount', () => {
    expect(guess('rhIL-2 100 U/mL')).toEqual({
      group: 'chem',
      type: 'Recombinant protein',
      name: 'rhIL-2',
      values: { species: 'Human' },
      amount: { value: '100', unit: 'U/mL' },
      why: 'rhIL-2 is a cytokine or growth factor',
      source: 'list',
    });
  });

  it('reads medium details and the vendor catalog', () => {
    expect(guess('DMEM high glucose, Gibco 11965-092')).toMatchObject({
      type: 'Medium',
      name: 'DMEM high glucose',
      values: { source: 'Gibco', catalog: '11965-092', glucose: 'High' },
    });
  });

  it('turns a supplemented medium into a recipe the material keeps', () => {
    const mix = guess('RPMI 1640 + 10% FBS + 1% pen/strep');
    expect(mix).toMatchObject({
      group: 'media',
      type: 'Medium',
      why: 'a mix of RPMI 1640, FBS and pen/strep',
    });
    expect(materialFromGuess(mix, EMPTY_LAB_MEMORY).values[RECIPE_FIELD]).toBe(
      'RPMI 1640 + 10% FBS + 1% pen/strep'
    );
    expect(guess('DMEM + 10% FBS').why).toBe('a mix of DMEM and FBS');
  });

  it('reads calcium and magnesium on a buffer', () => {
    expect(guess('DPBS without calcium and magnesium').values).toEqual({
      'calcium-and-magnesium': 'Without',
    });
  });

  it('turns a chemical with a molar concentration into a stock solution', () => {
    expect(guess('NaCl 5 M')).toMatchObject({
      group: 'media',
      type: 'Stock solution',
      name: 'NaCl',
      amount: { value: '5', unit: 'M' },
    });
    expect(guess('DMSO 100 mM')).toMatchObject({ type: 'Stock solution', name: 'DMSO' });
  });

  it('calls anything with a concentration a stock solution', () => {
    expect(guess('hello world 10 µM')).toMatchObject({
      type: 'Stock solution',
      name: 'hello world',
      amount: { value: '10', unit: 'µM' },
      source: 'pattern',
    });
  });

  it('prefers a known kit name and falls back to name keywords', () => {
    expect(guess('Human IL-6 ELISA kit')).toMatchObject({ type: 'Immunoassay kit' });
    expect(guess('V-PLEX Proinflammatory Panel 1 Human Kit')).toMatchObject({
      type: 'Immunoassay kit',
    });
    expect(guess('LEGENDplex Human Th Cytokine Panel')).toMatchObject({ type: 'Immunoassay kit' });
    expect(guess('EasySep Human T Cell Isolation Kit')).toMatchObject({
      type: 'Cell isolation kit',
    });
    expect(guess('Human CD8+ T cell isolation kit')).toMatchObject({ type: 'Cell isolation kit' });
    expect(guess('RNeasy Mini Kit')).toMatchObject({ type: 'Kit' });
    expect(guess('U-PLEX Human Cytokine Panel 10-spot')).toMatchObject({
      type: 'Immunoassay kit',
      values: { 'spots-per-well': '10' },
    });
    expect(guess('MULTI-ARRAY 96-well 3-spot plate').values['spots-per-well']).toBeUndefined();
    expect(guess('MSD 96-well 4-spot plate').values).toMatchObject({
      format: '96-well',
      'spots-per-well': '4',
    });
    expect(guess('MSD 96-well 4-spot plate').values['catalog']).toBeUndefined();
    expect(guess('SULFO-TAG NHS-Ester')).toMatchObject({ type: 'Chemical' });
    expect(guess('GAPDH forward primer')).toMatchObject({ group: 'mol', type: 'Oligo' });
    expect(guess('Actb_F')).toMatchObject({ type: 'Oligo', why: '"_F" in the name' });
  });
});

describe('guessMaterial biology', () => {
  it('reads a mouse genotype', () => {
    expect(guess('C57BL/6J Rag1-/- mice').values).toEqual({
      species: 'Mouse',
      genotype: 'Rag1-/-',
    });
  });

  it('splits a microbe into species and strain', () => {
    expect(guess('E. coli DH5α').values).toEqual({ species: 'E. coli', strain: 'DH5α' });
  });

  it('reads anticoagulant and preservation', () => {
    expect(guess('EDTA plasma').values).toEqual({ fluid: 'Plasma', anticoagulant: 'EDTA' });
    expect(guess('FFPE tumor tissue').values).toEqual({ preservation: 'FFPE' });
  });

  it('reads an RRID out of a cell line name', () => {
    expect(guess('HeLa RRID:CVCL_0030')).toMatchObject({
      type: 'Cell line',
      name: 'HeLa',
      values: { rrid: 'CVCL_0030', species: 'Human' },
    });
  });
});

describe('guessMaterial patterns', () => {
  it('reads supply shapes', () => {
    expect(guess('96-well flat-bottom TC-treated plate, sterile')).toMatchObject({
      group: 'supplies',
      type: 'Plate',
      values: { format: '96-well', surface: 'TC-treated', bottom: 'Flat', sterile: 'Yes' },
      why: '"96-well" reads as a plate',
    });
    expect(guess('1000 µL filter tips low retention').values).toEqual({
      volume: '1000 µL',
      filtered: 'Yes',
      'low-retention': 'Yes',
    });
  });

  it('reads accessions, PDB IDs and versions', () => {
    expect(guess('GSE12345')).toMatchObject({
      type: 'Dataset',
      values: { repository: 'GEO', 'accession-number': 'GSE12345' },
      why: 'GSE12345 is a GEO ID',
    });
    expect(guess('6VXX').values).toEqual({ repository: 'PDB', 'accession-number': '6VXX' });
    expect(guess('FlowJo v10.9.0').values).toEqual({ version: '10.9.0' });
  });

  it('reads DNA and peptide sequences', () => {
    expect(guess("5'-ATGCGTACGTTAGCATGC-3'")).toMatchObject({
      type: 'Oligo',
      values: { sequence: 'ATGCGTACGTTAGCATGC-' },
    });
    expect(guess('GILGFVFTL')).toMatchObject({
      type: 'Peptide',
      values: { sequence: 'GILGFVFTL' },
    });
  });

  it('keeps the full name and moves the vendor to manufacturer for instruments', () => {
    expect(guess('BD LSRFortessa X-20')).toMatchObject({
      group: 'equip',
      name: 'BD LSRFortessa X-20',
      values: { model: 'BD LSRFortessa', manufacturer: 'BD' },
    });
    expect(guess('Thermo Fisher centrifuge').values).toEqual({ manufacturer: 'Thermo Fisher' });
  });

  it('leaves unrecognized text unsorted', () => {
    expect(guess('random text here')).toMatchObject({
      group: 'unsorted',
      type: 'Other',
      source: 'none',
    });
  });
});

describe('guessMaterial memory and context', () => {
  it('lets a remembered type override the guess', () => {
    const remembered = {
      knownTypes: new Map([['hela', { group: 'bio', type: 'Primary cells' }]]),
      fluors: [],
    };
    expect(guessMaterial('HeLa', remembered)).toMatchObject({
      type: 'Primary cells',
      why: 'you filed it this way before',
      source: 'yours',
    });
  });

  it('keeps its own reason when memory agrees', () => {
    const remembered = {
      knownTypes: new Map([['hela', { group: 'bio', type: 'Cell line', why: 'already here' }]]),
      fluors: [],
    };
    expect(guessMaterial('HeLa', remembered)).toMatchObject({
      why: 'HeLa: known cell line',
      source: 'list',
    });
  });

  it('reads a fluor the file or this computer added as the conjugate', () => {
    const known = {
      knownTypes: new Map(),
      fluors: [{ name: 'Qx Fluor 512', lasers: [488], peak: 512 }],
    };
    expect(guessMaterial('CD4 Qx Fluor 512 RPA-T4', known)).toMatchObject({
      group: 'ab',
      type: 'Antibody',
      values: { target: 'CD4', conjugate: 'Qx Fluor 512', clone: 'RPA-T4' },
    });
    expect(guessMaterial('CD4 Qx Fluor 512 RPA-T4', nothingRemembered).values['conjugate']).toBe(
      undefined
    );
  });

  it('uses the table heading when nothing else matches', () => {
    expect(guessMaterial('mystery thing', nothingRemembered, { groupHint: 'mol' })).toMatchObject({
      group: 'mol',
      type: 'Other',
      why: 'from the table heading above it',
    });
  });

  it('reads vendor and identifier columns', () => {
    const context = { vendor: 'BioLegend', identifier: 'Cat# 300532; RRID:AB_2562598' };
    expect(guessMaterial('CD4 BV421', nothingRemembered, context).values).toEqual({
      source: 'BioLegend',
      rrid: 'AB_2562598',
      catalog: '300532',
      target: 'CD4',
      conjugate: 'BV421',
      laser: 'Violet 405',
    });
  });
});

describe('lookup lists and helpers', () => {
  it('suggests canonical vendor names only', () => {
    expect(VENDOR_NAMES).toContain('Thermo Fisher');
    expect(VENDOR_NAMES).toContain('BioLegend');
    expect(VENDOR_NAMES).not.toContain('ThermoFisher');
  });

  it('tells chemical conjugates apart from fluors', () => {
    expect(isNonFluorConjugate('HRP')).toBe(true);
    expect(isNonFluorConjugate('biotinylated')).toBe(true);
    expect(isNonFluorConjugate('PE')).toBe(false);
  });

  it('resolves fluor aliases to one name', () => {
    expect(findFluorName('AF647')).toBe('Alexa Fluor 647');
    expect(findFluorName('PE/Cyanine7')).toBe('PE-Cy7');
    expect(findFluorName('mCherry')).toBe('mCherry');
    expect(findFluorName('DMEM')).toBeUndefined();
  });
});

describe('guessMaterial reading what a name leaves unsaid', () => {
  it('reads an unlisted target from an antibody name and keeps the name as typed', () => {
    const typed = guess('DNA-PKcs (E6U3A) Rabbit Monoclonal Antibody');
    expect(typed.name).toBe('DNA-PKcs (E6U3A) Rabbit Monoclonal Antibody');
    expect(typed.values).toMatchObject({
      target: 'DNA-PKcs',
      clone: 'E6U3A',
      'host-species': 'Rabbit',
    });
  });

  it('takes a known clone written alone as the clone, not the target', () => {
    expect(guess('CD28.2 2 µg/mL soluble').values).toMatchObject({
      target: 'CD28',
      clone: 'CD28.2',
    });
  });

  it('writes phospho sites after the target and never as a clone', () => {
    const phospho = guess('Rabbit anti-p-ERK T202/Y204');
    expect(phospho.values['target']).toBe('pERK pT202/pY204');
    expect(phospho.values['clone']).toBeUndefined();
    expect(guess('anti-STAT3 Phospho (Tyr705) Antibody').values['target']).toBe('STAT3 pY705');
  });

  it('keeps a panel of antibodies under its typed name', () => {
    expect(guess('Mouse Vβ TCR Screening Panel').name).toBe('Mouse Vβ TCR Screening Panel');
  });

  it('lets what follows "with" add to a thing without deciding what it is', () => {
    expect(guess('autofluorescence quenching reagent with DAPI').type).not.toBe('Dye');
    expect(guess('LEGENDplex Inflammation Panel 1 (13-plex) w/ Filter Plate').type).toBe(
      'Immunoassay kit'
    );
  });

  it('reads a trademarked Vector as the company, not a plasmid', () => {
    expect(guess('Vector® trueVIEW™ quenching reagent').type).not.toBe('Plasmid');
  });

  it('files a drug from MSD under Merck Sharp & Dohme, an assay under Meso Scale Discovery', () => {
    expect(guessMaterial('Keytruda', nothingRemembered, { vendor: 'MSD' }).values['source']).toBe(
      'Merck Sharp & Dohme'
    );
    expect(
      guessMaterial('V-PLEX Proinflammatory Panel 1 Human Kit', nothingRemembered, {
        vendor: 'MSD',
      }).values['source']
    ).toBe('Meso Scale Discovery');
  });

  it("reads a maker's own catalog shape at the end of a name", () => {
    expect(guess('Dimethyl sulfoxide Hybri-Max D2650').values).toMatchObject({
      source: 'Sigma',
      catalog: 'D2650',
    });
    expect(guess('Human IFN-gamma Quantikine ELISA Kit DIF50C').values['catalog']).toBe('DIF50C');
  });

  it('never files gift wording as the source, and reads Addgene from the identifier', () => {
    const gift = (identifier: string) =>
      guessMaterial('pSPAX2', nothingRemembered, {
        vendor: 'A kind gift from Didier Trono',
        identifier,
      }).values['source'];
    expect(gift('Addgene plasmid #12260 (RRID:Addgene_12260)')).toBe('Addgene');
    expect(gift('N/A')).toBeUndefined();
  });

  it('spells out an abbreviated microbe it knows in full', () => {
    expect(guess('K. pneumoniae-396 (K1 strain)').values['species']).toBe('Klebsiella pneumoniae');
  });
});

describe('guessMaterial catalog numbers', () => {
  it('never takes a marker or fluor after a vendor as the catalog number', () => {
    const named = guess('BioLegend CD4 BV421');
    expect(named).toMatchObject({
      name: 'CD4 BV421',
      values: { source: 'BioLegend', target: 'CD4' },
    });
    expect(named.values['catalog']).toBeUndefined();
    expect(guess('Abcam CD8')).toMatchObject({
      type: 'Antibody',
      name: 'CD8',
      values: { source: 'Abcam', target: 'CD8' },
    });
  });

  it('keeps the typed text as the name when a vendor and catalog number are all there is', () => {
    expect(guess('Sigma D2650')).toMatchObject({
      name: 'Sigma D2650',
      values: { source: 'Sigma', catalog: 'D2650' },
    });
  });

  it('never takes a known clone or a listed drug at the end as the catalog number', () => {
    for (const [text, clone] of [
      ['CD3e PE 145-2C11', '145-2C11'],
      ['TCRb APC H57-597', 'H57-597'],
    ]) {
      expect(guess(text).values['clone']).toBe(clone);
      expect(guess(text).values['catalog']).toBeUndefined();
    }
    expect(guess('ROCK inhibitor Y-27632').values['catalog']).toBeUndefined();
  });

  it("never takes a protein or drug name as a maker's catalog number", () => {
    const recombinant = guess('Recombinant human IL6 R&D Systems');
    expect(recombinant).toMatchObject({
      name: 'Recombinant human IL6',
      values: { source: 'R&D Systems' },
    });
    expect(recombinant.values['catalog']).toBeUndefined();
    expect(guess('Human CXCL12 R&D').values['catalog']).toBeUndefined();
    expect(guess('MEK inhibitor U0126 Sigma').values['catalog']).toBeUndefined();
  });
});

describe('guessMaterial a word that is both an instrument and a target', () => {
  it('reads Helios as the target when the name carries a fluor, a label or "anti-"', () => {
    expect(guess('Helios PE')).toMatchObject({
      type: 'Antibody',
      name: 'Helios PE',
      values: { target: 'Helios', conjugate: 'PE' },
    });
    expect(guess('anti-Helios 22F6')).toMatchObject({
      type: 'Antibody',
      values: { target: 'Helios', clone: '22F6' },
    });
    expect(guess('Helios 156Gd')).toMatchObject({ type: 'Antibody', values: { target: 'Helios' } });
  });

  it('keeps Helios the instrument when nothing marks an antibody', () => {
    expect(guess('CyTOF Helios')).toMatchObject({ group: 'equip', type: 'Instrument' });
    expect(guess('Helios')).toMatchObject({ group: 'equip', type: 'Instrument' });
  });

  it('reads Helios with its known clone as the antibody, for either species the clone stains', () => {
    expect(guess('Helios 22F6')).toMatchObject({
      type: 'Antibody',
      values: {
        target: 'Helios',
        clone: '22F6',
        'host-species': 'Armenian hamster',
        reactivity: 'Human, Mouse',
      },
    });
    expect(guess('anti-mouse Helios 22F6 PE')).toMatchObject({
      type: 'Antibody',
      values: { clone: '22F6', 'host-species': 'Armenian hamster', reactivity: 'Mouse' },
    });
  });
});

describe('guessMaterial an RRID whose id holds a colon', () => {
  it('keeps the whole RRID and leaves none of it in the name', () => {
    const mice = guess('C57BL/6J mice RRID:IMSR_JAX:000664');
    expect(mice.values['rrid']).toBe('IMSR_JAX:000664');
    expect(mice.name).not.toContain('000664');
    expect(guess('Ai14 mice RRID:MGI:3809524').values['rrid']).toBe('MGI:3809524');
  });
});

describe('guessMaterial a name carrying its selection marker', () => {
  it('files the plasmid or cell line, not the antibiotic it is selected with', () => {
    expect(guess('pLKO.1 puro')).toMatchObject({ group: 'mol', type: 'Plasmid' });
    expect(guess('Jurkat puro')).toMatchObject({ type: 'Cell line' });
    expect(guess('puro')).toMatchObject({ type: 'Antibiotic or selection agent' });
  });
});

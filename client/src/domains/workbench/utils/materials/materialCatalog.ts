import { daysUntil } from '@shared/utils/dateExpiry';
import { CONCENTRATION_UNIT_IDS } from '@shared/utils/unitOptions';

import {
  ANTIBODY_DILUTION,
  CELLS_PER_VIAL,
  COATING_CONCENTRATION,
  FINAL_CONCENTRATION,
  LIVE_CELL_CONCENTRATION,
  LIVE_CELLS,
  MOLECULAR_WEIGHT,
  PER_TEST,
  PROTEIN_CONCENTRATION,
  RECONSTITUTION_VOLUME,
  STOCK_CONCENTRATION,
  TITER,
  TOP_CONCENTRATION,
  TOTAL_CELL_CONCENTRATION,
  TOTAL_CELLS,
  VIABILITY,
  VOLUME,
  VOLUME_MADE,
  VOLUME_PER_REACTION,
  VOLUME_PER_WELL,
} from '../terms/termList';
import { lowerLead, upperLead } from '../values/valueNames';

import type { FieldDefinition, MaterialItem } from '@odysseus/shared-schemas';

type FieldExtras = Partial<Omit<FieldDefinition, 'label' | 'kind'>>;

export const fieldKey = (label: string): string =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const field = (
  label: string,
  kind: FieldDefinition['kind'] = 'text',
  extras: FieldExtras = {}
): FieldDefinition => ({
  key: fieldKey(label),
  label,
  kind,
  scope: 'material',
  unit: '',
  options: [],
  ...extras,
});
const numberField = (label: string, unit = '', extras: FieldExtras = {}) =>
  field(label, 'number', { unit, ...extras });
const dateField = (label: string, extras: FieldExtras = {}) => field(label, 'date', extras);
const choiceField = (label: string, options: string[], extras: FieldExtras = {}) =>
  field(label, 'choice', { options, ...extras });

const CUSTOM_KEY_PREFIX = 'custom-';

export const customField = (label: string): FieldDefinition =>
  field(label, 'text', { key: `${CUSTOM_KEY_PREFIX}${fieldKey(label)}` });

export const isCustomFieldKey = (key: string): boolean => key.startsWith(CUSTOM_KEY_PREFIX);

export const UNIT_PER_ITEM = '*';

export const AMOUNT_FIELD = 'amount';
export const ANTIBODY_GROUP = 'ab';
export const BIO_GROUP = 'bio';
export const KITS_GROUP = 'kits';
export const EQUIPMENT_GROUP = 'equip';
export const SOFTWARE_GROUP = 'soft';
export const UNSORTED_GROUP = 'unsorted';
const INSTANCE_SCOPED: FieldExtras = { scope: 'instance' };
const RUN_SCOPED: FieldExtras = { scope: 'run' };
const YES_NO = ['Yes', 'No'];
const LASERS = [
  'UV 355',
  'Violet 405',
  'Blue 488',
  'Green 532',
  'Yellow-green 561',
  'Red 640',
  'Near-IR 808',
];
export const MOLAR_MASS_UNITS = ['g/mol', 'kDa'];

const stockField = (defaultUnit: string, extras: FieldExtras = {}) =>
  numberField(STOCK_CONCENTRATION.word, UNIT_PER_ITEM, {
    key: 'stock-concentration',
    defaultUnit,
    units: CONCENTRATION_UNIT_IDS,
    ...INSTANCE_SCOPED,
    ...extras,
  });
const finalField = (defaultUnit: string) =>
  numberField(FINAL_CONCENTRATION.word, UNIT_PER_ITEM, {
    key: 'final-concentration',
    defaultUnit,
    units: CONCENTRATION_UNIT_IDS,
    ...RUN_SCOPED,
  });
const molarMassField = (defaultUnit: string) =>
  numberField(MOLECULAR_WEIGHT.word, UNIT_PER_ITEM, {
    key: 'molecular-weight',
    defaultUnit,
    units: defaultUnit === 'kDa' ? ['kDa', 'g/mol'] : MOLAR_MASS_UNITS,
  });

export const REAGENT_UNITS = ['µL', '1:N', 'µg/mL', 'ng/mL'];

const stainingAmount = (defaultUnit: '1:N' | 'µL') =>
  numberField(ANTIBODY_DILUTION.word, UNIT_PER_ITEM, {
    key: AMOUNT_FIELD,
    defaultUnit,
    ...RUN_SCOPED,
    units: REAGENT_UNITS,
    nameByUnit: {
      '1:N': lowerLead(ANTIBODY_DILUTION.word),
      µL: lowerLead(PER_TEST.word),
      'µg/mL': lowerLead(FINAL_CONCENTRATION.word),
      'ng/mL': lowerLead(FINAL_CONCENTRATION.word),
    },
  });

const ANTIBODY_AMOUNT = stainingAmount('1:N');

const shortName = field('Short name');
export const SHORT_NAME_FIELD = shortName.key;

const consent = field('Consent or IRB reference');
const source = field('Source');
const catalog = field('Catalog #', 'text', { key: 'catalog' });
const lot = field('Lot', 'text', INSTANCE_SCOPED);
export const LOT_FIELD = lot.key;
const expires = dateField('Expires', { warnsWhenPast: true, ...INSTANCE_SCOPED });
const storage = field('Storage');
const hazard = field('Hazard or biosafety', 'text', { key: 'hazard' });
const notes = field('Notes', 'text', RUN_SCOPED);
const panel = field('Panel');
const recipe = field('Recipe', 'text', { key: 'recipe-note' });
export const RECIPE_FIELD = recipe.key;
const laser = choiceField('Laser', LASERS);
const conjugate = field('Conjugate');
export const CONJUGATE_FIELD = conjugate.key;
const species = field('Species');
export const SPECIES_FIELD = species.key;
const strength = field('Strength');
const MADE_HERE = [
  numberField(VOLUME_MADE.word, 'mL', { key: 'volume-made', ...INSTANCE_SCOPED }),
  dateField('Made on', INSTANCE_SCOPED),
  field('Made by', 'text', INSTANCE_SCOPED),
  choiceField('Sterile-filtered', YES_NO, INSTANCE_SCOPED),
];
const SOURCING = [source, catalog, lot];

const materialTail = (...extras: FieldDefinition[]): FieldDefinition[] => [
  ...SOURCING,
  expires,
  storage,
  ...extras,
  stockField('µM'),
  molarMassField('g/mol'),
  hazard,
  recipe,
  notes,
];
const PHYSICAL_TAIL = materialTail();
const STAIN_TAIL = materialTail(panel);
const SUPPLY_TAIL = [...SOURCING, storage, notes];
const model = field('Model');
const EQUIPMENT_TAIL = [model, field('Manufacturer'), notes];
const SOFTWARE_TAIL = [source, notes];

interface MaterialType {
  fields: readonly FieldDefinition[];
  starting: readonly string[];
}

interface MaterialGroup {
  key: string;
  label: string;
  types: Readonly<Record<string, MaterialType>>;
  other: MaterialType;
}

const uniqueByKey = (definitions: readonly FieldDefinition[]): FieldDefinition[] =>
  definitions.filter(
    (definition, at) => definitions.findIndex(other => other.key === definition.key) === at
  );

const keysOf = (definitions: readonly FieldDefinition[]): string[] =>
  definitions.map(definition => definition.key);

interface StartingField {
  starts: FieldDefinition;
}

type OwnField = FieldDefinition | StartingField;

const starts = (definition: FieldDefinition): StartingField => ({ starts: definition });
const isStarting = (own: OwnField): own is StartingField => 'starts' in own;
const definitionOf = (own: OwnField): FieldDefinition => (isStarting(own) ? own.starts : own);
const STARTING_SOURCING = SOURCING.map(starts);
const instanceSource = { ...source, ...INSTANCE_SCOPED };
const instanceCatalog = { ...catalog, ...INSTANCE_SCOPED };

const materialType = (
  tail: readonly FieldDefinition[],
  own: readonly OwnField[]
): MaterialType => ({
  fields: uniqueByKey([shortName, ...own.map(definitionOf), ...tail]),
  starting: [shortName.key, ...own.filter(isStarting).map(entry => entry.starts.key)],
});

function columnOrderOf(types: readonly MaterialType[]): string[] {
  const order: string[] = [];
  for (const { fields } of types) {
    const keys = keysOf(fields);
    for (let at = keys.length - 1; at >= 0; at -= 1) {
      if (order.includes(keys[at])) continue;
      const next = keys.slice(at + 1).find(key => order.includes(key));
      order.splice(next ? order.indexOf(next) : order.length, 0, keys[at]);
    }
  }
  return order;
}

function materialGroupOf(
  key: string,
  label: string,
  tail: readonly FieldDefinition[],
  otherOwn: readonly OwnField[],
  types: Readonly<Record<string, MaterialType>> = {}
): MaterialGroup {
  const other = materialType(tail, otherOwn);
  return { key, label, types, other };
}

const physical =
  (tail: readonly FieldDefinition[]) =>
  (...own: OwnField[]): MaterialType =>
    materialType(tail, own);
const bio = physical(PHYSICAL_TAIL);
const stain = physical(STAIN_TAIL);
const supply = physical(SUPPLY_TAIL);
export const CELL_COUNT_FIELDS = {
  totalConcentration: numberField(TOTAL_CELL_CONCENTRATION.word, 'cells/mL', {
    key: 'total-cell-conc',
    ...RUN_SCOPED,
  }),
  viability: numberField(VIABILITY.word, '%', RUN_SCOPED),
  liveConcentration: numberField(LIVE_CELL_CONCENTRATION.word, 'cells/mL', {
    key: 'live-cell-conc',
    ...RUN_SCOPED,
  }),
  volume: numberField(VOLUME.word, 'mL', { key: 'volume', ...RUN_SCOPED }),
  totalCells: numberField(TOTAL_CELLS.word, 'cells', { key: 'total-cells', ...RUN_SCOPED }),
  liveCells: numberField(LIVE_CELLS.word, 'cells', { key: 'live-cells', ...RUN_SCOPED }),
} as const;

export type CellCount = keyof typeof CELL_COUNT_FIELDS;

const COUNT_FIELDS: readonly FieldDefinition[] = Object.values(CELL_COUNT_FIELDS);

const CELL_COUNT_KEYS: ReadonlySet<string> = new Set(COUNT_FIELDS.map(count => count.key));

export const CELL_TYPES: readonly string[] = [
  'Cell line',
  'Primary cells',
  '3D culture',
  'Microbial strain',
];

export const TITER_DEFINITION = numberField(TITER.word, UNIT_PER_ITEM, {
  key: 'titer-per-ml',
  defaultUnit: TITER.unit,
  units: ['TU/mL', 'IU/mL', 'PFU/mL'],
  ...INSTANCE_SCOPED,
});
export const CELLS_PER_VIAL_DEFINITION = numberField(CELLS_PER_VIAL.word, 'cells', INSTANCE_SCOPED);
export const INSTANCE_VALUE_FIELDS: readonly FieldDefinition[] = [
  CELLS_PER_VIAL_DEFINITION,
  TITER_DEFINITION,
];
const internalId = field('Internal ID', 'text', INSTANCE_SCOPED);
const sourceId = field('Source ID', 'text', INSTANCE_SCOPED);
export const INTERNAL_ID_FIELD = internalId.key;
export const SOURCE_ID_FIELD = sourceId.key;

export const CELL_INSTANCE_FIELDS: readonly FieldDefinition[] = [
  field('Lot / vial', 'text', { key: 'lot-vial', ...INSTANCE_SCOPED }),
  CELLS_PER_VIAL_DEFINITION,
  ...COUNT_FIELDS,
];

const target = field('Target');
const clone = field('Clone');
const isotype = field('Isotype');
const hostSpecies = field('Host species');
const tissue = field('Tissue');
const sex = choiceField('Sex', ['Female', 'Male', 'Mixed']);
const collected = dateField('Collected', INSTANCE_SCOPED);
const passage = numberField('Passage', '', RUN_SCOPED);
const strain = field('Strain');
const genotype = field('Genotype');
const matrix = field('Matrix');
const sourceSample = field('Source sample');
const purity = field('Purity');
const casNumber = field('CAS number');
const activity = field('Activity', 'text', INSTANCE_SCOPED);
const sequence = field('Sequence');
const targetGene = field('Target gene');
const chemistry = field('Chemistry');
const volume = field('Volume');
const size = field('Size');
const poreSize = field('Pore size');
const kitVersion = field('Kit version');
export const SPOT_COUNTS = ['1', '4', '7', '10'];
const spotsPerWell = choiceField('Spots per well', SPOT_COUNTS);
const protocolVersion = field('Protocol version');
const rrid = field('RRID');
const stainAmount = ANTIBODY_AMOUNT;
const topConcentration = numberField(TOP_CONCENTRATION.word, UNIT_PER_ITEM, {
  key: 'top-concentration',
  defaultUnit: 'pg/mL',
  units: ['pg/mL', 'ng/mL', 'µg/mL', 'mM', 'µM', 'nM'],
  ...RUN_SCOPED,
});

export const MATERIAL_GROUPS: readonly MaterialGroup[] = [
  materialGroupOf(BIO_GROUP, 'Biological material', PHYSICAL_TAIL, STARTING_SOURCING, {
    'Cell line': bio(
      starts(species),
      starts(field('Tissue of origin')),
      field('Disease'),
      sex,
      starts(field('Medium')),
      starts(passage),
      field('Genetic modification'),
      field('Culture conditions'),
      ...STARTING_SOURCING,
      rrid,
      dateField('Authentication date', INSTANCE_SCOPED),
      dateField('Mycoplasma test date', INSTANCE_SCOPED),
      ...COUNT_FIELDS
    ),
    'Primary cells': bio(
      starts(species),
      starts(tissue),
      starts(internalId),
      starts(sourceId),
      starts(field('Isolation method')),
      collected,
      dateField('Frozen', INSTANCE_SCOPED),
      starts(instanceSource),
      starts(instanceCatalog),
      starts(lot),
      ...COUNT_FIELDS,
      consent
    ),
    '3D culture': bio(
      starts(species),
      starts(field('Source line or donor', 'text', INSTANCE_SCOPED)),
      starts(matrix),
      starts(passage),
      numberField('Days in culture', '', RUN_SCOPED),
      ...COUNT_FIELDS,
      ...MADE_HERE
    ),
    Tissue: bio(
      starts(species),
      starts(tissue),
      starts(choiceField('Preservation', ['Fresh', 'Frozen', 'FFPE'])),
      starts(internalId),
      starts(sourceId),
      collected,
      field('Section thickness', 'text', RUN_SCOPED),
      instanceSource,
      instanceCatalog,
      consent
    ),
    'Body fluid': bio(
      starts(choiceField('Fluid', ['Serum', 'Plasma', 'Whole blood', 'CSF', 'Urine', 'Other'])),
      starts(field('Anticoagulant')),
      starts(internalId),
      starts(sourceId),
      collected,
      numberField('Freeze-thaw count', '', RUN_SCOPED),
      numberField(ANTIBODY_DILUTION.word, '1:N', { key: 'dilution', ...RUN_SCOPED }),
      instanceSource,
      instanceCatalog,
      consent
    ),
    Organism: bio(
      starts(species),
      starts(strain),
      starts(genotype),
      starts(sex),
      starts(field('Age')),
      starts(source),
      starts(catalog),
      field('Animal or cohort ID', 'text', INSTANCE_SCOPED),
      field('Protocol number')
    ),
    'Microbial strain': bio(
      starts(species),
      starts(strain),
      starts(genotype),
      starts(field('Antibiotic resistance')),
      field('Stock ID', 'text', INSTANCE_SCOPED),
      numberField('OD at use', '', RUN_SCOPED),
      source,
      catalog,
      ...COUNT_FIELDS
    ),
    'Virus or vector': bio(
      starts(field('Virus type')),
      starts(field('Construct')),
      starts(TITER_DEFINITION),
      field('Serotype or pseudotype'),
      field('Biosafety level'),
      ...SOURCING,
      ...MADE_HERE
    ),
    'Nucleic acid sample': bio(
      starts(choiceField('Nucleic acid', ['DNA', 'RNA'])),
      starts(sourceSample),
      starts(stockField('ng/µL')),
      numberField('A260/280', '', INSTANCE_SCOPED),
      numberField('RIN', '', INSTANCE_SCOPED),
      ...MADE_HERE
    ),
    'Protein sample': bio(
      starts(sourceSample),
      starts(stockField('mg/mL')),
      field('Lysis buffer'),
      ...MADE_HERE
    ),
  }),
  materialGroupOf(ANTIBODY_GROUP, 'Antibodies & stains', STAIN_TAIL, STARTING_SOURCING, {
    Antibody: stain(
      starts(target),
      starts(clone),
      starts(conjugate),
      starts(isotype),
      hostSpecies,
      field('Reactivity'),
      starts(laser),
      starts(stainAmount),
      starts(stockField('µg/mL')),
      ...STARTING_SOURCING,
      starts(molarMassField('kDa')),
      expires,
      storage,
      rrid,
      field('Application'),
      panel
    ),
    'Secondary reagent': stain(
      starts(field('Target species and isotype')),
      starts(conjugate),
      starts(laser),
      hostSpecies,
      choiceField('Cross-adsorbed', YES_NO),
      starts(stainAmount),
      starts(stockField('µg/mL')),
      ...STARTING_SOURCING
    ),
    'Isotype control': stain(
      starts(isotype),
      clone,
      starts(conjugate),
      starts(laser),
      starts(field('Matched antibody')),
      hostSpecies,
      starts(stainAmount),
      starts(stockField('µg/mL')),
      ...STARTING_SOURCING,
      molarMassField('kDa')
    ),
    Dye: stain(
      starts(target),
      starts(laser),
      starts(choiceField('Fixable', YES_NO)),
      field('Excitation and emission'),
      starts(stainAmount),
      starts(stockField('µM')),
      ...STARTING_SOURCING
    ),
    Multimer: stain(
      starts(field('Specificity')),
      starts(conjugate),
      starts(laser),
      starts(stainAmount),
      starts(stockField('µg/mL')),
      ...STARTING_SOURCING
    ),
    'Fc block': stain(
      starts(species),
      starts(stainingAmount('µL')),
      starts(stockField('mg/mL')),
      ...STARTING_SOURCING
    ),
    Beads: stain(
      starts(choiceField('Purpose', ['Compensation', 'Counting', 'Calibration', 'Stimulation'])),
      starts(field('Captures')),
      numberField('Beads per µL', '', INSTANCE_SCOPED),
      ...STARTING_SOURCING
    ),
  }),
  materialGroupOf('chem', 'Chemicals & proteins', PHYSICAL_TAIL, STARTING_SOURCING, {
    Chemical: bio(
      starts(casNumber),
      starts(molarMassField('g/mol')),
      starts(stockField('mM')),
      field('Formula'),
      starts(purity),
      starts(hazard),
      field('Grade'),
      ...STARTING_SOURCING
    ),
    'Drug or inhibitor': bio(
      starts(target),
      starts(stockField('mM')),
      starts(field('Vehicle')),
      starts(finalField('µM')),
      starts(molarMassField('g/mol')),
      casNumber,
      ...STARTING_SOURCING
    ),
    'Recombinant protein': bio(
      starts(species),
      starts(field('Tag')),
      starts(choiceField('Carrier-free', YES_NO)),
      starts(stockField('µg/mL')),
      starts(finalField('ng/mL')),
      activity,
      field('Expression host'),
      starts(molarMassField('kDa')),
      ...STARTING_SOURCING
    ),
    Enzyme: bio(
      starts(activity),
      starts(stockField('mg/mL')),
      starts(field('Reaction buffer')),
      ...STARTING_SOURCING
    ),
    'Antibiotic or selection agent': bio(
      starts(choiceField('Purpose', ['Selection', 'Contamination control'])),
      starts(stockField('mg/mL')),
      starts(finalField('µg/mL')),
      ...STARTING_SOURCING
    ),
    'Transfection reagent': bio(
      starts(field('Ratio to nucleic acid', 'text', RUN_SCOPED)),
      starts(numberField(VOLUME_PER_WELL.word, 'µL', { key: 'volume-per-well', ...RUN_SCOPED })),
      ...STARTING_SOURCING
    ),
    Stimulant: bio(
      starts(field('Target or pathway')),
      starts(stockField('µM')),
      starts(finalField('ng/mL')),
      starts(field('Duration', 'text', RUN_SCOPED)),
      ...STARTING_SOURCING
    ),
    Peptide: bio(
      starts(sequence),
      starts(stockField('mM')),
      field('Modifications'),
      purity,
      molarMassField('g/mol'),
      ...STARTING_SOURCING
    ),
    Standard: bio(
      starts(topConcentration),
      starts(numberField(RECONSTITUTION_VOLUME.word, 'µL', { key: 'reconstitution-volume' })),
      ...STARTING_SOURCING
    ),
    'Detection reagent': bio(
      starts(
        choiceField('Detection', [
          'Colorimetric',
          'Chemiluminescent',
          'Electrochemiluminescent',
          'Fluorescent',
        ])
      ),
      starts(field('Read wavelength')),
      ...STARTING_SOURCING
    ),
    Solvent: bio(starts(field('Grade')), purity, starts(hazard), ...STARTING_SOURCING),
  }),
  materialGroupOf('media', 'Media, buffers & solutions', PHYSICAL_TAIL, STARTING_SOURCING, {
    Medium: bio(
      starts(field('Base medium')),
      field('Glucose'),
      field('Glutamine'),
      choiceField('Phenol red', YES_NO),
      ...STARTING_SOURCING,
      ...MADE_HERE
    ),
    Buffer: bio(
      starts(strength),
      starts(choiceField('Calcium and magnesium', ['With', 'Without'])),
      starts(numberField('pH')),
      stainingAmount('µL'),
      ...STARTING_SOURCING,
      ...MADE_HERE
    ),
    Supplement: bio(
      starts(finalField('%')),
      starts(choiceField('Heat-inactivated', YES_NO)),
      ...STARTING_SOURCING
    ),
    'Stock solution': bio(
      starts(stockField('mM')),
      starts(field('Solvent')),
      starts(dateField('Made on', INSTANCE_SCOPED)),
      field('Aliquot ID', 'text', INSTANCE_SCOPED),
      field('Made by', 'text', INSTANCE_SCOPED)
    ),
    'Fix or perm': bio(
      starts(field('Fixative or detergent')),
      starts(strength),
      starts(stockField('%')),
      starts(field('Time', 'text', RUN_SCOPED)),
      ...STARTING_SOURCING
    ),
    'Coating or matrix': bio(
      starts(matrix),
      starts(
        numberField(COATING_CONCENTRATION.word, 'µg/mL', {
          key: 'coating-concentration',
          ...RUN_SCOPED,
        })
      ),
      numberField(PROTEIN_CONCENTRATION.word, 'mg/mL', {
        ...INSTANCE_SCOPED,
        key: 'protein-concentration',
      }),
      ...STARTING_SOURCING
    ),
    'Mounting medium': bio(
      starts(choiceField('DAPI', ['With', 'Without'])),
      starts(choiceField('Hardening', YES_NO)),
      ...STARTING_SOURCING
    ),
  }),
  materialGroupOf(KITS_GROUP, 'Kits & assays', PHYSICAL_TAIL, STARTING_SOURCING, {
    Kit: bio(
      starts(kitVersion),
      starts(field('Components used', 'text', RUN_SCOPED)),
      protocolVersion,
      ...STARTING_SOURCING
    ),
    'Immunoassay kit': bio(
      starts(field('Analytes')),
      starts(species),
      starts(numberField('Sample dilution', '1:N', { key: 'sample-dilution', ...RUN_SCOPED })),
      starts(topConcentration),
      field('Standard lot', 'text', INSTANCE_SCOPED),
      spotsPerWell,
      kitVersion,
      protocolVersion,
      ...STARTING_SOURCING
    ),
    'Cell isolation kit': bio(
      starts(field('Target cells')),
      starts(choiceField('Selection', ['Positive', 'Negative', 'Depletion'])),
      starts(species),
      field('Starting sample'),
      field('Separation'),
      ...STARTING_SOURCING
    ),
  }),
  materialGroupOf('mol', 'Molecular biology', PHYSICAL_TAIL, STARTING_SOURCING, {
    Oligo: bio(
      starts(sequence),
      starts(targetGene),
      starts(stockField('µM')),
      field('Modifications'),
      field('Purification'),
      field('Tm'),
      ...STARTING_SOURCING
    ),
    Probe: bio(
      starts(field('Assay ID')),
      starts(target),
      starts(field('Reporter and quencher')),
      sequence,
      ...STARTING_SOURCING
    ),
    Plasmid: bio(
      starts(field('Insert')),
      starts(field('Backbone')),
      starts(field('Resistance')),
      starts(stockField('ng/µL')),
      field('Repository ID'),
      choiceField('Sequence verified', YES_NO, INSTANCE_SCOPED),
      starts(source),
      ...MADE_HERE
    ),
    'siRNA or guide RNA': bio(
      starts(targetGene),
      starts(sequence),
      starts(stockField('µM')),
      ...STARTING_SOURCING
    ),
    'Master mix': bio(
      starts(chemistry),
      starts(
        numberField(VOLUME_PER_REACTION.word, 'µL', { key: 'volume-per-reaction', ...RUN_SCOPED })
      ),
      ...STARTING_SOURCING
    ),
    Ladder: bio(
      starts(field('Size range')),
      starts(numberField('Amount loaded', 'µL', RUN_SCOPED)),
      ...STARTING_SOURCING
    ),
  }),
  materialGroupOf('supplies', 'Supplies', SUPPLY_TAIL, STARTING_SOURCING, {
    Plate: supply(
      starts(
        choiceField('Format', [
          '6-well',
          '12-well',
          '24-well',
          '48-well',
          '96-well',
          '384-well',
          '1536-well',
        ])
      ),
      starts(choiceField('Surface', ['TC-treated', 'High-binding', 'Low-binding', 'Untreated'])),
      starts(choiceField('Color', ['Clear', 'White', 'Black'])),
      starts(choiceField('Bottom', ['Flat', 'Round', 'V'])),
      spotsPerWell,
      choiceField('Sterile', YES_NO),
      ...STARTING_SOURCING
    ),
    Tube: supply(
      starts(volume),
      starts(field('Material')),
      choiceField('Low-binding', YES_NO),
      choiceField('Sterile', YES_NO),
      ...STARTING_SOURCING
    ),
    'Flask or dish': supply(
      starts(size),
      starts(field('Surface')),
      choiceField('Vented', YES_NO),
      ...STARTING_SOURCING
    ),
    Tips: supply(
      starts(volume),
      starts(choiceField('Filtered', YES_NO)),
      choiceField('Low-retention', YES_NO),
      ...STARTING_SOURCING
    ),
    Filter: supply(
      starts(poreSize),
      starts(field('Membrane')),
      field('Format'),
      ...STARTING_SOURCING
    ),
    'Column or cartridge': supply(starts(chemistry), field('Capacity'), ...STARTING_SOURCING),
    'Slide or coverslip': supply(
      starts(size),
      starts(field('Coating')),
      field('Thickness'),
      ...STARTING_SOURCING
    ),
    Gel: supply(
      starts(field('Percentage')),
      starts(field('Wells')),
      chemistry,
      ...STARTING_SOURCING
    ),
    Membrane: supply(
      starts(choiceField('Membrane type', ['PVDF', 'Nitrocellulose'])),
      starts(poreSize),
      ...STARTING_SOURCING
    ),
  }),
  materialGroupOf(EQUIPMENT_GROUP, 'Equipment', EQUIPMENT_TAIL, [starts(model)], {
    Instrument: materialType(EQUIPMENT_TAIL, [
      starts(model),
      field('Manufacturer'),
      field('Asset or serial ID'),
      field('Location'),
      field('Settings'),
      dateField('Calibration date'),
      field('Software version'),
    ]),
  }),
  materialGroupOf(SOFTWARE_GROUP, 'Software & data', SOFTWARE_TAIL, [starts(source)], {
    Software: materialType(SOFTWARE_TAIL, [
      starts(field('Version')),
      field('Settings or template file'),
    ]),
    Dataset: materialType(SOFTWARE_TAIL, [
      starts(field('Repository')),
      starts(field('Accession number')),
      dateField('Date deposited'),
    ]),
  }),
  materialGroupOf(UNSORTED_GROUP, 'Unsorted', PHYSICAL_TAIL, STARTING_SOURCING),
];

const CUSTOM_GROUP_PREFIX = 'custom:';
const GROUP_BY_KEY = new Map(MATERIAL_GROUPS.map(group => [group.key, group]));

export function materialGroup(key: string): MaterialGroup {
  const known = GROUP_BY_KEY.get(key);
  if (known) return known;
  const label = key.startsWith(CUSTOM_GROUP_PREFIX) ? key.slice(CUSTOM_GROUP_PREFIX.length) : key;
  return materialGroupOf(key, label, PHYSICAL_TAIL, STARTING_SOURCING);
}

export const materialGroupsOf = (customGroups: readonly string[]): MaterialGroup[] => [
  ...MATERIAL_GROUPS,
  ...customGroups.map(label => materialGroup(`${CUSTOM_GROUP_PREFIX}${label}`)),
];

export function materialTypeOf(group: string, type: string): MaterialType {
  const { types, other } = materialGroup(group);
  return types[type] ?? other;
}

const FIELD_BY_KEY: ReadonlyMap<string, FieldDefinition> = new Map(
  MATERIAL_GROUPS.flatMap(group =>
    [...Object.values(group.types), group.other].flatMap(({ fields }) =>
      fields.map(definition => [definition.key, definition] as const)
    )
  ).reverse()
);

export const isMaterialFieldKey = (key: string): boolean => FIELD_BY_KEY.has(key);

export const materialFieldByKey = (key: string): FieldDefinition | undefined =>
  FIELD_BY_KEY.get(key);

const listedOrder = (listed: readonly string[], type: string): number => {
  const at = listed.indexOf(type);
  return at === -1 ? listed.length : at;
};

export function columnRank(items: readonly MaterialItem[]): (key: string) => number {
  const group = items.length ? materialGroup(items[0].group) : undefined;
  const listed = group ? Object.keys(group.types) : [];
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
  const typesHere = [...counts.keys()].sort(
    (x, y) =>
      (counts.get(y) ?? 0) - (counts.get(x) ?? 0) || listedOrder(listed, x) - listedOrder(listed, y)
  );
  const order = group
    ? columnOrderOf([...typesHere.map(type => materialTypeOf(group.key, type)), group.other])
    : [];
  return key => {
    const at = order.indexOf(key);
    return at === -1 ? order.length : at;
  };
}

type FieldOwner = Pick<MaterialItem, 'group' | 'type' | 'customFields'>;

export const offeredMaterialFields = (item: FieldOwner): FieldDefinition[] =>
  uniqueByKey([...materialTypeOf(item.group, item.type).fields, ...item.customFields]);

type FieldScope = FieldDefinition['scope'];

export function fieldScopes(item: FieldOwner): (key: string) => FieldScope | undefined {
  const offered = new Map(offeredMaterialFields(item).map(field => [field.key, field.scope]));
  return key => offered.get(key) ?? FIELD_BY_KEY.get(key)?.scope;
}

export function materialFields(item: MaterialItem): FieldDefinition[] {
  const offered = offeredMaterialFields(item);
  const offeredKeys = new Set(keysOf(offered));
  const kept = item.shownFields.flatMap(key => {
    const definition = FIELD_BY_KEY.get(key);
    return definition && !offeredKeys.has(key) && item.values[key]?.trim() ? [definition] : [];
  });
  return [...offered, ...kept];
}

export const canBeMaterialValue = (definition: FieldDefinition, isCounted: boolean): boolean =>
  definition.kind === 'number' && !(isCounted && CELL_COUNT_KEYS.has(definition.key));

export const isMaterialValue = (
  item: MaterialItem,
  definition: FieldDefinition,
  isCounted: boolean
): boolean =>
  item.shownFields.includes(definition.key) && canBeMaterialValue(definition, isCounted);

const PLACEHOLDER_TEXT = /^(n\/?a|none|[-–—])$/i;

export const isPlaceholder = (value: string): boolean => PLACEHOLDER_TEXT.test(value.trim());

export const isExpiredValue = (definition: FieldDefinition, value: string): boolean =>
  !!definition.warnsWhenPast && (daysUntil(value) ?? 0) < 0;

export const fieldUnit = (
  item: Pick<MaterialItem, 'units'>,
  definition: FieldDefinition
): string =>
  definition.unit === UNIT_PER_ITEM
    ? (item.units[definition.key] ?? definition.defaultUnit ?? '')
    : definition.unit;

export function fieldLabel(item: MaterialItem, definition: FieldDefinition): string {
  const label =
    item.fieldLabels[definition.key] ??
    definition.nameByUnit?.[fieldUnit(item, definition)] ??
    definition.label;
  return upperLead(label);
}

export const columnLabel = (items: readonly MaterialItem[], definition: FieldDefinition): string =>
  items.map(item => item.fieldLabels[definition.key]).find(Boolean) ?? definition.label;

export function fieldName(item: MaterialItem, definition: FieldDefinition): string {
  const label =
    item.fieldLabels[definition.key] ??
    definition.nameByUnit?.[fieldUnit(item, definition)] ??
    definition.label;
  return `${item.name.trim()} ${label.toLowerCase()}`;
}

const LABEL_FIELDS = ['source', 'catalog', 'model', 'version'];

export const materialLabel = (item: MaterialItem): string =>
  LABEL_FIELDS.filter(key => item.shownFields.includes(key))
    .map(key => (item.values[key] ?? '').trim())
    .filter(Boolean)
    .join(' ');

export const materialValueId = (materialId: string, fieldKey: string): string =>
  `${materialId}:${fieldKey}`;

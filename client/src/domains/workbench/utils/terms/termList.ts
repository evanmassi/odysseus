import { LABWARE_KIND_PLURALS, MIXED_LABWARE_WORDS } from '../plateMap/labwareCatalog';

import type { UnitKind } from '@odysseus/shared-schemas';

export interface Term {
  key: string;
  word: string;
  alsoAccepted: readonly string[];
  formerly?: readonly string[];
  meaning?: string;
  unitKind?: UnitKind;
  unit?: string;
}

export const VOLUME: Term = {
  key: 'volume',
  word: 'Vol.',
  alsoAccepted: ['Volume'],
  unitKind: 'volume',
  unit: 'µL',
};

export const MASS: Term = {
  key: 'mass',
  word: 'Mass',
  alsoAccepted: [],
  formerly: ['Amount'],
  unitKind: 'mass',
  unit: 'µg',
};

export const VOLUME_PER_WELL: Term = {
  key: 'volume-per-well',
  word: 'Vol./well',
  meaning: 'Volume of it added to each well',
  alsoAccepted: ['Volume per well', 'Vol/well', 'Vol per well', 'Volume/well', 'Volume added'],
  unitKind: 'volume',
  unit: 'µL',
};

export const CELLS_PER_WELL: Term = {
  key: 'cells-per-well',
  word: 'Cells/well',
  meaning: 'Cells added to each well',
  alsoAccepted: ['Cells per well', 'Per well'],
  unitKind: 'cell-count',
  unit: 'cells',
};

export const MASS_PER_WELL: Term = {
  key: 'mass-per-well',
  word: 'Mass/well',
  meaning: 'Mass of it added to each well',
  alsoAccepted: ['Mass per well', 'Amount per well', 'Per well'],
  unitKind: 'mass',
  unit: 'µg',
};

export const DILUTION_VOLUME_PER_WELL: Term = {
  key: 'dilution-volume-per-well',
  word: 'Dilution vol./well',
  meaning: 'Volume of each dilution added to each well, unless a dilution sets its own',
  alsoAccepted: ['Dilution volume per well', 'Dilution vol/well', 'Dilution volume/well'],
  unitKind: 'volume',
  unit: 'µL',
};

export const TOTAL_WELL_VOLUME: Term = {
  key: 'total-well-volume',
  word: 'Total well vol.',
  meaning: 'Total liquid in each well',
  alsoAccepted: ['Well volume', 'Total well volume', 'Final well volume'],
  unitKind: 'volume',
  unit: 'µL',
};

export const EXTRA: Term = {
  key: 'extra',
  word: 'Extra (dead vol.)',
  meaning: 'Extra made on top of what the wells use, to cover dead volume',
  alsoAccepted: ['Extra', 'Overage', 'Dead volume', 'Dead vol.'],
  unitKind: 'percent',
  unit: '%',
};

export const TOTAL_CELL_CONCENTRATION: Term = {
  key: 'total-cell-concentration',
  word: 'Total cell conc.',
  meaning: 'Cells per mL in the suspension, live and dead',
  alsoAccepted: ['Total cell concentration', 'Cell conc.', 'Cell concentration', 'Total count'],
  formerly: ['Count'],
  unitKind: 'count-conc',
  unit: 'cells/mL',
};

export const LIVE_CELL_CONCENTRATION: Term = {
  key: 'live-cell-concentration',
  word: 'Live cell conc.',
  meaning: 'Live cells per mL in the suspension; plating uses this',
  alsoAccepted: [
    'Live cell concentration',
    'Viable cell conc.',
    'Viable cell concentration',
    'Live count',
  ],
  unitKind: 'count-conc',
  unit: 'cells/mL',
};

export const TOTAL_CELLS: Term = {
  key: 'total-cells',
  word: 'Total cells',
  meaning: 'All the cells in the suspension, live and dead',
  alsoAccepted: [],
  unitKind: 'cell-count',
  unit: 'cells',
};

export const LIVE_CELLS: Term = {
  key: 'live-cells',
  word: 'Live cells',
  meaning: 'Live cells in the whole suspension',
  alsoAccepted: ['Viable cells'],
  unitKind: 'cell-count',
  unit: 'cells',
};

export const PLATING_CONCENTRATION: Term = {
  key: 'plating-concentration',
  word: 'Plating conc.',
  meaning: 'Cells per mL to plate at: cells/well ÷ vol./well',
  alsoAccepted: ['Plating concentration'],
  unitKind: 'count-conc',
  unit: 'cells/mL',
};

export const STOCK_CONCENTRATION: Term = {
  key: 'stock-concentration',
  word: 'Stock conc.',
  meaning: 'Concentration of the stock you start from',
  alsoAccepted: ['Stock concentration'],
};

export const FINAL_CONCENTRATION: Term = {
  key: 'final-concentration',
  word: 'Final conc.',
  meaning: 'Concentration it ends at in the well',
  alsoAccepted: ['Final concentration', 'Final in the well', 'In the well'],
  formerly: ['Concentration'],
};

export const MIX_CONCENTRATION: Term = {
  key: 'mix-concentration',
  word: 'Mix conc.',
  meaning: 'Concentration of this ingredient in the mix',
  alsoAccepted: ['In the mix'],
};

export const MOLECULAR_WEIGHT: Term = {
  key: 'molecular-weight',
  word: 'MW',
  meaning: 'Molecular weight, to turn a mass into molar',
  alsoAccepted: ['Molecular weight'],
};

export const PROTEIN_CONCENTRATION: Term = {
  key: 'protein-concentration',
  word: 'Protein conc.',
  alsoAccepted: ['Protein concentration'],
};

export const COATING_CONCENTRATION: Term = {
  key: 'coating-concentration',
  word: 'Coating conc.',
  alsoAccepted: ['Coating concentration'],
};

export const VOLUME_PER_REACTION: Term = {
  key: 'volume-per-reaction',
  word: 'Vol./reaction',
  alsoAccepted: ['Volume per reaction'],
  unitKind: 'volume',
  unit: 'µL',
};

export const VOLUME_MADE: Term = {
  key: 'volume-made',
  word: 'Vol. made',
  alsoAccepted: ['Volume made'],
  unitKind: 'volume',
  unit: 'mL',
};

export const RECONSTITUTION_VOLUME: Term = {
  key: 'reconstitution-volume',
  word: 'Reconstitution vol.',
  alsoAccepted: ['Reconstitution volume'],
  unitKind: 'volume',
  unit: 'µL',
};

export const ANTIBODY_DILUTION: Term = {
  key: 'antibody-dilution',
  word: 'Dil.',
  meaning: 'How far the antibody is diluted for staining',
  alsoAccepted: ['Dilution'],
};

export const PER_TEST: Term = {
  key: 'per-test',
  word: 'Per test',
  alsoAccepted: [],
  formerly: ['Amount'],
  unitKind: 'volume',
  unit: 'µL',
};

export const MOI: Term = {
  key: 'moi',
  word: 'MOI',
  meaning: 'Infectious units added per cell',
  alsoAccepted: ['Multiplicity of infection'],
};

export const TITER: Term = {
  key: 'titer',
  word: 'Titer',
  meaning: 'Infectious units per mL of the stock',
  alsoAccepted: ['Titer per mL', 'Titre'],
  unitKind: 'count-conc',
  unit: 'TU/mL',
};

export const TOTAL_NEEDED: Term = {
  key: 'total-needed',
  word: 'Total needed',
  meaning: 'Total to prepare: amount per well × wells × extra',
  alsoAccepted: ['Needed', 'Cells needed'],
};

export const TOTAL_VOLUME_NEEDED: Term = {
  key: 'total-volume-needed',
  word: 'Total vol. needed',
  meaning: 'Total volume to prepare: vol./well × wells × extra',
  alsoAccepted: [],
  formerly: ['Mix'],
};

export const CELLS_PER_VIAL: Term = {
  key: 'cells-per-vial',
  word: 'Cells per vial',
  alsoAccepted: [],
};

export const VIABILITY: Term = {
  key: 'viability',
  word: 'Viability',
  meaning: 'Share of the cells that are alive',
  alsoAccepted: [],
  unitKind: 'percent',
  unit: '%',
};

export const WELLS: Term = { key: 'wells', word: 'Wells', alsoAccepted: [] };

export const WELLS_USED: Term = { key: 'wells-used', word: 'Wells used', alsoAccepted: [] };

export const MIX_VOLUME_PER_WELL: Term = {
  key: 'cocktail-volume-per-well',
  word: 'Staining vol./well',
  meaning: 'Volume of the staining mix each well gets',
  alsoAccepted: [
    'Mix vol./well',
    'Cocktail vol./well',
    'Stain volume',
    'Cocktail volume per well',
    'Stain vol./well',
  ],
  unitKind: 'volume',
  unit: 'µL',
};

export const MIX = 'Mix';

export const MIX_WELLS: Term = {
  key: 'cocktail-wells',
  word: 'Mix wells',
  alsoAccepted: [],
  formerly: ['Cocktail wells', 'Wells'],
};

export const WORKING_STRENGTH: Term = {
  key: 'working-strength',
  word: 'Working strength',
  meaning: 'How many times stronger the prep is than in the well',
  alsoAccepted: [],
  formerly: ['Working'],
};

export const WORKING_DILUTION: Term = {
  key: 'working-dilution',
  word: 'Working dil.',
  meaning: 'How far the stock is diluted to make the working solution',
  alsoAccepted: ['Working dilution'],
};

export const WORKING_CONCENTRATION: Term = {
  key: 'working-concentration',
  word: 'Working conc.',
  meaning: 'Concentration of the prep before it goes in the well',
  alsoAccepted: ['Working concentration'],
};

export const TOP_CONCENTRATION: Term = {
  key: 'top-concentration',
  word: 'Top conc.',
  meaning: 'Concentration of the strongest point',
  alsoAccepted: ['Top concentration', 'Top dose'],
};

export const TOP_DILUTION: Term = {
  key: 'top-dilution',
  word: 'Top dil.',
  meaning: 'Dilution of the strongest point',
  alsoAccepted: ['Top dilution'],
};

export const TOP_AMOUNT: Term = {
  key: 'top-amount',
  word: 'Top amount',
  meaning: 'Amount at the strongest point',
  alsoAccepted: ['Top dose'],
};

export const TOP_VOLUME: Term = {
  key: 'top-volume',
  word: 'Top vol.',
  meaning: 'Volume made in the strongest point of the prep',
  alsoAccepted: ['Top well volume', 'Top well vol.'],
  unitKind: 'volume',
  unit: 'µL',
};

export const TOP_WORKING_CONCENTRATION: Term = {
  key: 'top-working-concentration',
  word: 'Top working conc.',
  alsoAccepted: [],
  formerly: ['Top working'],
};

export const DILUTION_FACTOR: Term = {
  key: 'dilution-factor',
  word: 'Dil. factor',
  meaning: 'How much each point is diluted from the one before',
  alsoAccepted: ['Dilution factor', 'DF'],
  formerly: ['Fold'],
};

export const ROUND_TO: Term = {
  key: 'round-to',
  word: 'Round to',
  meaning: 'Volumes round up to this, to match your pipette',
  alsoAccepted: [],
};

export const POINTS: Term = {
  key: 'points',
  word: 'Points',
  meaning: 'How many points the series has',
  alsoAccepted: [],
};

export const TOP_POSITION = 'Top';

export const REPLICATES: Term = {
  key: 'replicates',
  word: 'Replicates',
  meaning: 'Wells holding the same point',
  alsoAccepted: ['Reps', 'Wells per point'],
};

export const VOLUME_NEEDED: Term = {
  key: 'volume-needed',
  word: 'Vol. needed',
  meaning: 'Volume of working solution each point needs, extra included',
  alsoAccepted: ['Volume needed'],
  unitKind: 'volume',
};

export const DILUENT_IN_TOP: Term = {
  key: 'diluent-in-top',
  word: 'Diluent in top',
  alsoAccepted: [],
  formerly: ['Diluent in well 1'],
};

export const CONDITION_NOUNS: Readonly<Record<string, string>> = {
  centrifuge: 'Centrifuge',
  spin: 'Centrifuge',
  pellet: 'Centrifuge',
  incubate: 'Incubation',
  block: 'Blocking',
  stain: 'Staining',
  wash: 'Wash',
  thaw: 'Thaw',
  warm: 'Warming',
  wait: 'Wait',
  shake: 'Shaking',
  vortex: 'Vortex',
  fix: 'Fixation',
  lyse: 'Lysis',
  permeabilize: 'Perm',
  coat: 'Coating',
  stimulate: 'Stim.',
  develop: 'Development',
  digest: 'Digestion',
  sonicate: 'Sonication',
  treat: 'Treatment',
};

const CONDITION_MEASURES: ReadonlyArray<{
  kinds: readonly UnitKind[];
  word: string;
  formerly: readonly string[];
  unit?: string;
}> = [
  { kinds: ['time'], word: 'time', formerly: [], unit: 'min' },
  { kinds: ['temperature'], word: 'temp.', formerly: ['temperature'], unit: '°C' },
  { kinds: ['g-force', 'rotor-speed'], word: 'speed', formerly: [] },
];

const FORMER_NOUNS: Readonly<Record<string, readonly string[]>> = {
  Centrifuge: ['Spin'],
  'Stim.': ['Stimulation'],
};

export const conditionMeasure = (kind: string): string | undefined =>
  CONDITION_MEASURES.find(measure => measure.kinds.some(candidate => candidate === kind))?.word;

const CONDITION_TERMS: readonly Term[] = [...new Set(Object.values(CONDITION_NOUNS))].flatMap(
  noun =>
    CONDITION_MEASURES.map(measure => {
      const nouns = [noun, ...(FORMER_NOUNS[noun] ?? [])];
      const measures = [measure.word, ...measure.formerly];
      const word = `${noun} ${measure.word}`;
      return {
        key: `condition:${word}`,
        word,
        alsoAccepted: nouns
          .flatMap(each => measures.map(part => `${each} ${part}`))
          .filter(spelling => spelling !== word),
        unitKind: measure.kinds.length === 1 ? measure.kinds[0] : undefined,
        unit: measure.unit,
      };
    })
);

export const TERMS: readonly Term[] = [
  VOLUME,
  MASS,
  VOLUME_PER_WELL,
  CELLS_PER_WELL,
  MASS_PER_WELL,
  DILUTION_VOLUME_PER_WELL,
  TOTAL_WELL_VOLUME,
  EXTRA,
  TOTAL_CELL_CONCENTRATION,
  LIVE_CELL_CONCENTRATION,
  TOTAL_CELLS,
  LIVE_CELLS,
  PLATING_CONCENTRATION,
  STOCK_CONCENTRATION,
  FINAL_CONCENTRATION,
  MIX_CONCENTRATION,
  MOLECULAR_WEIGHT,
  PROTEIN_CONCENTRATION,
  COATING_CONCENTRATION,
  VOLUME_PER_REACTION,
  VOLUME_MADE,
  RECONSTITUTION_VOLUME,
  ANTIBODY_DILUTION,
  PER_TEST,
  MOI,
  TITER,
  TOTAL_NEEDED,
  TOTAL_VOLUME_NEEDED,
  CELLS_PER_VIAL,
  VIABILITY,
  WELLS,
  WELLS_USED,
  WELLS_USED,
  MIX_VOLUME_PER_WELL,
  MIX_WELLS,
  WORKING_STRENGTH,
  WORKING_DILUTION,
  WORKING_CONCENTRATION,
  TOP_CONCENTRATION,
  TOP_DILUTION,
  TOP_AMOUNT,
  TOP_VOLUME,
  TOP_WORKING_CONCENTRATION,
  DILUTION_FACTOR,
  POINTS,
  ROUND_TO,
  REPLICATES,
  VOLUME_NEEDED,
  DILUENT_IN_TOP,
  ...CONDITION_TERMS,
];

export const PER_WELL_TERMS: readonly Term[] = [VOLUME_PER_WELL, CELLS_PER_WELL, MASS_PER_WELL];

export const ASSAY_SETUP_TERMS: readonly Term[] = [
  TOTAL_WELL_VOLUME,
  EXTRA,
  MIX_VOLUME_PER_WELL,
  DILUTION_VOLUME_PER_WELL,
  ROUND_TO,
  TOP_CONCENTRATION,
  TOP_DILUTION,
  TOP_AMOUNT,
  DILUTION_FACTOR,
  POINTS,
  REPLICATES,
];

const SAMPLE_PLURALS = { ...LABWARE_KIND_PLURALS, sample: MIXED_LABWARE_WORDS.plural };

export type SampleNoun = keyof typeof SAMPLE_PLURALS;

export const SAMPLE_NOUNS = Object.keys(SAMPLE_PLURALS) as SampleNoun[];

const PER_SAMPLE_TERMS: readonly Term[] = [
  ...PER_WELL_TERMS,
  WELLS,
  WELLS_USED,
  TOTAL_WELL_VOLUME,
  MIX_VOLUME_PER_WELL,
];

const withLeadCase = (like: string, word: string) =>
  /^[A-Z]/.test(like) ? word[0].toUpperCase() + word.slice(1) : word;

const inSampleNoun = (text: string, noun: SampleNoun) =>
  text
    .replace(/\bwells\b/gi, found => withLeadCase(found, SAMPLE_PLURALS[noun]))
    .replace(/\bwell\b/gi, found => withLeadCase(found, noun));

export const perLabwareKind = (term: Term, noun: SampleNoun): Term =>
  noun === 'well'
    ? term
    : {
        ...term,
        word: inSampleNoun(term.word, noun),
        alsoAccepted: term.alsoAccepted.map(spelling => inSampleNoun(spelling, noun)),
      };

export const isPerSample = (term: Term): boolean => PER_SAMPLE_TERMS.includes(term);

export const formsOnEveryLabware = (term: Term): readonly Term[] =>
  isPerSample(term) ? SAMPLE_NOUNS.map(noun => perLabwareKind(term, noun)) : [term];

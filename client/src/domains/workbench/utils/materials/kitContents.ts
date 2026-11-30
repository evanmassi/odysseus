export interface KitPartTemplate {
  name: string;
  group: string;
  type: string;
  values: Readonly<Record<string, string>>;
  isForAnalytes?: boolean;
}

interface KitLine {
  pattern: RegExp;
  parts: (subject: string) => KitPartTemplate[];
  isSingleAnalyte?: boolean;
}

const part = (
  name: string,
  group: string,
  type: string,
  values: Record<string, string> = {}
): KitPartTemplate => ({ name, group, type, values });

const plate = (name: string) => part(name, 'supplies', 'Plate', { format: '96-well' });
const buffer = (name: string) => part(name, 'media', 'Buffer');
const standard = (name: string) => part(name, 'chem', 'Standard');
const antibody = (name: string, conjugate?: string): KitPartTemplate => ({
  ...part(name, 'ab', 'Antibody', conjugate ? { conjugate } : {}),
  isForAnalytes: true,
});
const detection = (name: string, kind: string) =>
  part(name, 'chem', 'Detection reagent', { detection: kind });

const GOLD_READ_BUFFER_B = detection('MSD GOLD Read Buffer B', 'Electrochemiluminescent');
const SMALL_SPOT_PLATE = plate('MSD GOLD 96-Well Small Spot Streptavidin SECTOR Plate');
const SULFO_TAG = 'SULFO-TAG';

const vPlexParts = (subject: string, diluents: readonly string[]) => [
  plate(`${subject} plate`),
  standard(`${subject} calibrator blend`),
  antibody(`${subject} detection antibodies`, SULFO_TAG),
  ...diluents.map(buffer),
  GOLD_READ_BUFFER_B,
];

const rPlexAntibodySet = (subject: string) => [
  antibody(`${subject} capture antibody`, 'Biotin'),
  antibody(`${subject} detection antibody`, SULFO_TAG),
  standard(`${subject} calibrator`),
];

const sandwichElisaSet = (subject: string) => [
  antibody(`${subject} capture antibody`),
  antibody(`${subject} detection antibody`, 'Biotin'),
  standard(`${subject} standard`),
];

const KIT_LINES: readonly KitLine[] = [
  {
    pattern: /\bv-?plex\b.*\b(cytokine|chemokine) panel 1\b/i,
    parts: subject => vPlexParts(subject, ['Diluent 43', 'Diluent 3']),
  },
  {
    pattern: /\bv-?plex\b.*\bvascular injury panel 2\b/i,
    parts: subject => vPlexParts(subject, ['Diluent 100', 'Diluent 101']),
  },
  { pattern: /\bv-?plex\b/i, parts: subject => vPlexParts(subject, ['Diluent 2', 'Diluent 3']) },
  {
    pattern: /\bu-?plex\b.*\b(group|combo|panel|multiplex)\b/i,
    parts: subject => [
      plate(`${subject} U-PLEX plate`),
      part(`${subject} U-PLEX Linkers`, 'chem', 'Chemical'),
      antibody(`${subject} antibody sets`, SULFO_TAG),
      standard(`${subject} calibrator`),
      buffer('Diluent 57'),
      buffer('Diluent 3'),
      buffer('U-PLEX Stop Solution'),
      GOLD_READ_BUFFER_B,
    ],
  },
  {
    pattern: /\bu-?plex\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      SMALL_SPOT_PLATE,
      antibody(`${subject} antibody set`, SULFO_TAG),
      standard(`${subject} calibrator`),
      buffer('Diluent 100'),
      buffer('Diluent 57'),
      buffer('Diluent 3'),
      GOLD_READ_BUFFER_B,
    ],
  },
  { pattern: /\br-?plex\b.*\bantibody set\b/i, parts: rPlexAntibodySet, isSingleAnalyte: true },
  {
    pattern: /\br-?plex\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      ...rPlexAntibodySet(subject),
      SMALL_SPOT_PLATE,
      buffer('Diluent 100'),
      GOLD_READ_BUFFER_B,
    ],
  },
  {
    pattern: /\bs-?plex\b/i,
    parts: subject => [
      plate(`${subject} S-PLEX plate`),
      buffer(`${subject} coating solution`),
      antibody(`${subject} TURBO-BOOST antibodies`),
      standard(`${subject} calibrator blend`),
      buffer('Blocker S1'),
      buffer('Blocker S2'),
      detection('S-PLEX Enhance E1', 'Electrochemiluminescent'),
      detection('S-PLEX Enhance E2', 'Electrochemiluminescent'),
      detection('S-PLEX Enhance E3', 'Electrochemiluminescent'),
      detection('S-PLEX Detect D1', 'Electrochemiluminescent'),
      detection('S-PLEX Detect D2', 'Electrochemiluminescent'),
      buffer('Diluent 58'),
      buffer('Diluent 59'),
      buffer('Diluent 100'),
      GOLD_READ_BUFFER_B,
    ],
  },
  {
    pattern: /\blegendplex\b/i,
    parts: subject => [
      part('LEGENDplex PE setup beads', 'ab', 'Beads', { purpose: 'Calibration' }),
      part('LEGENDplex raw setup beads', 'ab', 'Beads', { purpose: 'Calibration' }),
      part(`${subject} capture beads`, 'ab', 'Beads'),
      antibody(`${subject} detection antibodies`, 'Biotin'),
      standard(`${subject} standard cocktail`),
      part('LEGENDplex SA-PE', 'ab', 'Secondary reagent', { conjugate: 'PE' }),
      buffer('LEGENDplex Matrix B'),
      buffer('LEGENDplex Assay Buffer'),
      buffer('LEGENDplex Wash Buffer (20X)'),
      part('LEGENDplex V-bottom plate', 'supplies', 'Plate', { format: '96-well', bottom: 'V' }),
    ],
  },
  {
    pattern: /\bduoset\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      ...sandwichElisaSet(subject),
      part('DuoSet Streptavidin-HRP', 'ab', 'Secondary reagent', { conjugate: 'HRP' }),
    ],
  },
  {
    pattern: /\bquantikine\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      plate(`${subject} Quantikine microplate`),
      standard(`${subject} standard`),
      antibody(`${subject} conjugate`, 'HRP'),
      buffer(`${subject} assay diluent`),
      buffer(`${subject} calibrator diluent`),
      buffer('Quantikine Wash Buffer Concentrate'),
      detection('Quantikine Color Reagent A', 'Colorimetric'),
      detection('Quantikine Color Reagent B', 'Colorimetric'),
      buffer('Quantikine Stop Solution'),
    ],
  },
  {
    pattern: /\b(uncoated elisa|ready-?set-?go)\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      ...sandwichElisaSet(subject),
      buffer('Invitrogen ELISA Coating Buffer (10X)'),
      buffer('5X ELISA/ELISPOT Diluent'),
      part('Invitrogen Streptavidin-HRP (100X)', 'ab', 'Secondary reagent', { conjugate: 'HRP' }),
      detection('Invitrogen TMB Substrate Solution', 'Colorimetric'),
    ],
  },
  {
    pattern: /\belisa ?pro\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      plate(`${subject} ELISA Pro precoated plate`),
      standard(`${subject} standard`),
      antibody(`${subject} detection antibody`, 'Biotin'),
      part('Mabtech SA-HRP', 'ab', 'Secondary reagent', { conjugate: 'HRP' }),
      buffer('Mabtech Standard Reconstitution Buffer A8'),
      buffer('Mabtech Wash Buffer (20x)'),
      buffer('Mabtech ELISA Diluent'),
      buffer('Mabtech SA-HRP Diluent'),
      detection('Mabtech TMB Substrate', 'Colorimetric'),
      buffer('Mabtech Stop Solution'),
    ],
  },
  {
    pattern: /\belisa max\b.*\bdeluxe\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      ...sandwichElisaSet(subject),
      part('ELISA MAX Avidin-HRP (1000X)', 'ab', 'Secondary reagent', { conjugate: 'HRP' }),
      detection('ELISA MAX Substrate Solution A', 'Colorimetric'),
      detection('ELISA MAX Substrate Solution B', 'Colorimetric'),
      buffer('ELISA MAX Coating Buffer A (5X)'),
      buffer('ELISA MAX Assay Diluent A (5X)'),
    ],
  },
  {
    pattern: /\belisa max\b/i,
    isSingleAnalyte: true,
    parts: subject => [
      ...sandwichElisaSet(subject),
      part('ELISA MAX Avidin-HRP (1000X)', 'ab', 'Secondary reagent', { conjugate: 'HRP' }),
    ],
  },
  {
    pattern: /\beasysep\b.*\bpositive\b/i,
    parts: subject => [
      part(`${subject} cocktail`, 'ab', 'Antibody'),
      part('EasySep Dextran RapidSpheres 50100', 'ab', 'Beads'),
    ],
  },
  {
    pattern: /\beasysep\b/i,
    parts: subject => [
      part(`${subject} cocktail`, 'ab', 'Antibody'),
      part('EasySep Dextran RapidSpheres 50103', 'ab', 'Beads'),
    ],
  },
  {
    pattern: /\bisolation kit\b.*\b(miltenyi|macs)\b|\b(miltenyi|macs)\b.*\bisolation kit\b/i,
    parts: subject => [
      antibody(`${subject} biotin-antibody cocktail`, 'Biotin'),
      part(`${subject} MicroBead cocktail`, 'ab', 'Beads'),
    ],
  },
];

const BRAND_WORDS =
  /\b(v-?plex|u-?plex|r-?plex|s-?plex|plus|legendplex|duoset|quantikine|uncoated|ready-?set-?go!?|elisa ?pro|elisa max|deluxe|standard set|easysep|macs|miltenyi|msd|meso scale discovery|biolegend|r&d systems|invitrogen|mabtech|stemcell|kits?|assays?|elisa|sets?|human|mouse|rat|hu|ms)\b/gi;
const WHITESPACE_RUNS = /\s+/g;
const EDGE_PUNCTUATION = /^[\s,;:-]+|[\s,;:-]+$/g;

export function kitSubject(kitName: string): string {
  return kitName
    .replace(/[()]/g, ' ')
    .replace(BRAND_WORDS, ' ')
    .replace(WHITESPACE_RUNS, ' ')
    .replace(EDGE_PUNCTUATION, '');
}

const HUMAN = String.raw`.*\b(human|hu)\b`;

const PANEL_ANALYTES: readonly { pattern: RegExp; analytes: string }[] = [
  {
    pattern: new RegExp(String.raw`\bv-?plex\b.*\bproinflammatory panel 1\b${HUMAN}`, 'i'),
    analytes: 'IFN-γ, IL-1β, IL-2, IL-4, IL-6, IL-8, IL-10, IL-12p70, IL-13, TNF-α',
  },
  {
    pattern: new RegExp(String.raw`\bv-?plex\b.*\bcytokine panel 1\b${HUMAN}`, 'i'),
    analytes: 'GM-CSF, IL-1α, IL-5, IL-7, IL-12/IL-23p40, IL-15, IL-16, IL-17A, TNF-β, VEGF-A',
  },
  {
    pattern: new RegExp(String.raw`\bv-?plex\b.*\bchemokine panel 1\b${HUMAN}`, 'i'),
    analytes: 'Eotaxin, Eotaxin-3, IP-10, MCP-1, MCP-4, MDC, MIP-1α, MIP-1β, TARC',
  },
  {
    pattern: new RegExp(String.raw`\bs-?plex\b.*\bproinflammatory panel 1\b${HUMAN}`, 'i'),
    analytes: 'IFN-γ, IL-1β, IL-2, IL-4, IL-6, IL-10, IL-12p70, IL-17A, TNF-α',
  },
  {
    pattern: /\blegendplex\b.*\bhuman inflammation panel 1\b/i,
    analytes:
      'IL-1β, IFN-α2, IFN-γ, TNF-α, MCP-1, IL-6, IL-8, IL-10, IL-12p70, IL-17A, IL-18, IL-23, IL-33',
  },
];

const lineOf = (kitName: string): KitLine | undefined =>
  KIT_LINES.find(candidate => candidate.pattern.test(kitName));

const subjectOf = (kitName: string): string => kitSubject(kitName) || kitName.trim();

export function knownKitParts(kitName: string): KitPartTemplate[] {
  const line = lineOf(kitName);
  return line ? line.parts(subjectOf(kitName)) : [];
}

export function knownKitAnalytes(kitName: string): string | undefined {
  const panel = PANEL_ANALYTES.find(candidate => candidate.pattern.test(kitName));
  if (panel) return panel.analytes;
  return lineOf(kitName)?.isSingleAnalyte ? kitSubject(kitName) || undefined : undefined;
}

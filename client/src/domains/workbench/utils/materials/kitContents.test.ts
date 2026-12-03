import { blankProtocol } from '../protocolFile/blankProtocol';

import { kitSubject, knownKitAnalytes, knownKitParts } from './kitContents';
import { guessMaterial } from './materialGuesser';
import { materialFromGuess } from './materialItems';
import { addUsualParts, kitPartsOf } from './materialKits';
import { EMPTY_LAB_MEMORY, learnFromMaterials, materialKnowledge } from './materialMemory';
import {
  kitPartLabel,
  kitPartPrefix,
  missingDefaultParts,
  nameOverKit,
  nameUnderKit,
  usualPartsOf,
} from './usualKitParts';

const partNames = (kitName: string) => knownKitParts(kitName).map(part => part.name);

const kitNamed = (name: string) =>
  materialFromGuess(guessMaterial(name, materialKnowledge(EMPTY_LAB_MEMORY, blankProtocol())), {
    ...EMPTY_LAB_MEMORY,
  });

describe('known kit contents', () => {
  it('names parts for what the kit measures', () => {
    expect(kitSubject('V-PLEX Proinflammatory Panel 1 Human Kit')).toBe('Proinflammatory Panel 1');
    expect(kitSubject('U-PLEX Human IFN-γ Assay')).toBe('IFN-γ');
    expect(kitSubject('Human IL-6 DuoSet ELISA')).toBe('IL-6');
  });

  it("brings a V-PLEX panel's own diluents and GOLD Read Buffer B", () => {
    expect(partNames('V-PLEX Proinflammatory Panel 1 Human Kit')).toEqual([
      'Proinflammatory Panel 1 plate',
      'Proinflammatory Panel 1 calibrator blend',
      'Proinflammatory Panel 1 detection antibodies',
      'Diluent 2',
      'Diluent 3',
      'MSD GOLD Read Buffer B',
    ]);
    expect(partNames('V-PLEX Cytokine Panel 1 Human Kit')).toContain('Diluent 43');
  });

  it('tells a single U-PLEX assay from a multiplex group', () => {
    expect(partNames('U-PLEX Human IFN-γ Assay')).toEqual([
      'MSD GOLD 96-Well Small Spot Streptavidin SECTOR Plate',
      'IFN-γ antibody set',
      'IFN-γ calibrator',
      'Diluent 100',
      'Diluent 57',
      'Diluent 3',
      'MSD GOLD Read Buffer B',
    ]);
    expect(partNames('U-PLEX Biomarker Group 1 (hu) Assays')).toContain('U-PLEX Stop Solution');
  });

  it("brings the human IFN-γ Quantikine kit's own diluents, however IFN-γ is spelled", () => {
    const parts = [
      'IFN-γ Quantikine microplate',
      'IFN-γ standard',
      'IFN-γ conjugate',
      'Assay Diluent RD1-63',
      'Calibrator Diluent RD5P',
      'Quantikine Wash Buffer Concentrate',
      'Quantikine Color Reagent A',
      'Quantikine Color Reagent B',
      'Quantikine Stop Solution',
    ];
    expect(partNames('RnD systems human IFNg quantikine elisa kit')).toEqual(parts);
    expect(partNames('Human IFN-gamma Quantikine ELISA Kit')).toEqual(parts);
    expect(knownKitAnalytes('Human IFN-gamma Quantikine ELISA Kit')).toBe('IFN-γ');
    expect(partNames('Human IL-6 Quantikine ELISA Kit')).toContain('IL-6 calibrator diluent');
  });

  it("brings a LEGENDplex panel's own matrix and the plate its name asks for", () => {
    const filterKit = 'LEGENDplex Human Inflammation Panel 1 (13-plex) with Filter Plate';
    expect(kitSubject(filterKit)).toBe('Inflammation Panel 1');
    expect(partNames(filterKit)).toContain('LEGENDplex Matrix B3');
    expect(partNames(filterKit)).toContain('LEGENDplex filter plate');
    expect(partNames('LEGENDplex Mouse Th Cytokine Panel')).toContain('LEGENDplex Matrix B');
    expect(partNames('LEGENDplex Mouse Th Cytokine Panel')).toContain('LEGENDplex V-bottom plate');
  });

  it("brings an ELISA MAX Deluxe set's own substrate", () => {
    expect(partNames('ELISA MAX Deluxe Set Human IFN-γ')).toContain(
      'ELISA MAX Substrate Solution D'
    );
    expect(partNames('ELISA MAX Deluxe Set Mouse IFN-γ')).toContain(
      'ELISA MAX Substrate Solution F'
    );
    expect(partNames('ELISA MAX Deluxe Set Human IL-6')).toContain('ELISA MAX Substrate Solution');
  });

  it('knows nothing for a kit outside the listed lines', () => {
    expect(partNames('RNeasy Mini Kit')).toEqual([]);
  });
});

describe('usual kit parts', () => {
  it('adds the usual parts with their types and the kit source, numbering a listed name', () => {
    const protocol = blankProtocol();
    const kit = kitNamed('Human IL-6 DuoSet ELISA');
    kit.values['source'] = 'R&D Systems';
    const listedStandard = materialFromGuess(
      {
        group: 'chem',
        type: 'Standard',
        name: 'IL-6 standard',
        values: {},
        why: '',
        source: 'list',
      },
      EMPTY_LAB_MEMORY
    );
    protocol.materials.items = [kit, listedStandard];
    const known = materialKnowledge(EMPTY_LAB_MEMORY, protocol);
    addUsualParts(protocol, kit.id, 'IL-6', usualPartsOf(kit, EMPTY_LAB_MEMORY, known));
    const parts = kitPartsOf(protocol.materials.items, kit.id);
    expect(parts.map(part => [part.name, part.type])).toEqual([
      ['IL-6 capture antibody', 'Antibody'],
      ['IL-6 detection antibody', 'Antibody'],
      ['IL-6 standard 2', 'Standard'],
      ['DuoSet Streptavidin-HRP', 'Secondary reagent'],
    ]);
    expect(parts[0].values['source']).toBe('R&D Systems');
    expect(parts[0].values['target']).toBe('IL-6');
  });

  it('gives a kit its own copy of a reagent another kit already brought', () => {
    const protocol = blankProtocol();
    const uPlex = kitNamed('U-PLEX Human IFN-γ Assay');
    const vPlex = kitNamed('V-PLEX Proinflammatory Panel 1 Human Kit');
    protocol.materials.items = [uPlex, vPlex];
    const known = materialKnowledge(EMPTY_LAB_MEMORY, protocol);
    for (const kit of [uPlex, vPlex]) {
      addUsualParts(
        protocol,
        kit.id,
        kitPartLabel(kit),
        usualPartsOf(kit, EMPTY_LAB_MEMORY, known)
      );
    }
    const vPlexParts = kitPartsOf(protocol.materials.items, vPlex.id).map(part => part.name);
    expect(vPlexParts).toContain('Proinflammatory Panel 1 Diluent 3');
    expect(vPlexParts).toContain('Proinflammatory Panel 1 MSD GOLD Read Buffer B');
    expect(vPlex.values['analytes']).toBe(
      'IFN-γ, IL-1β, IL-2, IL-4, IL-6, IL-8, IL-10, IL-12p70, IL-13, TNF-α'
    );
    expect(uPlex.values['analytes']).toBe('IFN-γ');
  });

  it("remembers a kit's parts by its catalog # and brings them back", () => {
    const protocol = blankProtocol();
    const kit = kitNamed('Human IL-6 DuoSet ELISA');
    kit.values['catalog'] = 'DY206';
    protocol.materials.items = [kit];
    const known = materialKnowledge(EMPTY_LAB_MEMORY, protocol);
    addUsualParts(protocol, kit.id, 'IL-6', usualPartsOf(kit, EMPTY_LAB_MEMORY, known));
    protocol.materials.items = protocol.materials.items.filter(
      item => item.name !== 'DuoSet Streptavidin-HRP'
    );
    const memory = learnFromMaterials(EMPTY_LAB_MEMORY, protocol.materials.items);
    expect(memory.kitParts['dy206']).toHaveLength(3);
    const again = kitNamed('IL-6 DuoSet');
    again.values['catalog'] = 'DY206';
    expect(usualPartsOf(again, memory, known).map(part => part.name)).toEqual([
      'IL-6 capture antibody',
      'IL-6 detection antibody',
      'IL-6 standard',
    ]);
  });

  it("offers the defaults a kit lacks, counting a kit's own copies as present", () => {
    const kit = kitNamed('U-PLEX Human IFN-γ Assay');
    const parts = ['IFN-γ Diluent 3', 'Diluent 35', 'MSD GOLD Read Buffer B 2'].map(name =>
      materialFromGuess(
        { group: 'media', type: 'Buffer', name, values: {}, why: '', source: 'list' },
        EMPTY_LAB_MEMORY
      )
    );
    expect(missingDefaultParts(kit, parts)).toEqual([
      'MSD GOLD 96-Well Small Spot Streptavidin SECTOR Plate',
      'IFN-γ antibody set',
      'IFN-γ calibrator',
      'Diluent 100',
      'Diluent 57',
    ]);
  });

  const shownUnder = (partName: string, kitLabel: string) =>
    nameUnderKit(partName, kitPartPrefix(partName, kitLabel));

  it('shows a part under its kit without the kit name in front', () => {
    expect(shownUnder('Proinflammatory Panel 1 Diluent 3', 'Proinflammatory Panel 1')).toBe(
      'Diluent 3'
    );
    expect(shownUnder('IFN-γ calibrator', 'IFN-γ')).toBe('Calibrator');
    expect(shownUnder('MSD GOLD Read Buffer B', 'IFN-γ')).toBe('MSD GOLD Read Buffer B');
    expect(shownUnder('IFN-γ', 'IFN-γ')).toBe('IFN-γ');
  });

  it('edits the shown part name and keeps the kit name out of sight in front', () => {
    const prefix = kitPartPrefix('Proinflammatory Panel 1 Diluent 3', 'Proinflammatory Panel 1');
    expect(nameOverKit('Diluent 4', 'Proinflammatory Panel 1 Diluent 3', prefix)).toBe(
      'Proinflammatory Panel 1 Diluent 4'
    );
    expect(nameOverKit('', 'Proinflammatory Panel 1 D', prefix)).toBe('');
    expect(nameOverKit('D', '', prefix)).toBe('Proinflammatory Panel 1 D');
    expect(
      nameOverKit('Proinflammatory Panel 1 Diluent 9', 'Proinflammatory Panel 1 Diluent 3', prefix)
    ).toBe('Proinflammatory Panel 1 Diluent 9');
    expect(nameOverKit('Calibrator', 'MSD GOLD Read Buffer B', '')).toBe('Calibrator');
  });

  it('keeps a lowercase start the shown name only capitalized', () => {
    const prefix = kitPartPrefix('IFN-γ calibrator', 'IFN-γ');
    expect(nameOverKit('Calibrators', 'IFN-γ calibrator', prefix)).toBe('IFN-γ calibrators');
    expect(nameOverKit('Standard', 'IFN-γ calibrator', prefix)).toBe('IFN-γ Standard');
  });
});

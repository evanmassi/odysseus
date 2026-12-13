import { materialNamed } from './materialLookup';
import { linkPlateName, plateNameOffers } from './plateNameOffers';
import { linkPlateNames } from './renameFollowing';

import type { Protocol } from '@odysseus/shared-schemas';

const material = (id: string, name: string) => ({
  id,
  group: 'bio',
  type: 'Other',
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

function protocolWith(names: string[], ignored: string[] = []): Protocol {
  const protocol = {
    ignoredSuggestions: ignored,
    materials: {
      items: [material('m-raji', 'Raji-Luc'), material('m-stim', 'Stim X description')],
      customGroups: [],
    },
    values: { items: [], rows: [{ id: 'mix', mixName: 'Th17 cocktail' }] },
    calculations: { items: [] },
    cards: [
      { id: 'materials', type: 'materials' },
      { id: 'values', type: 'values' },
    ],
    plateMaps: [
      {
        id: 'map',
        title: 'Plate',
        lines: [
          {
            id: 'line',
            name: '',
            role: 'auto',
            values: names.map(name => ({ id: name, text: name, color: '#123456' })),
          },
        ],
        samples: Object.fromEntries(
          names.map((name, index) => [`p:A${index + 1}`, { line: { valueId: name } }])
        ),
      },
    ],
  } as unknown as Protocol;
  linkPlateNames(protocol);
  return protocol;
}

describe('plate names offered to Materials', () => {
  it('offers names with no material, mix or condition wording', () => {
    const protocol = protocolWith([
      'STX',
      'Raji-Luc',
      'Raji-Luc + T cells',
      'Th17 cocktail',
      'Targets only',
      'No drug',
      'Control',
      'IL-6 standard',
      'Anti-CD3',
    ]);
    expect(plateNameOffers(protocol).map(offer => [offer.name, offer.wellCount])).toEqual([
      ['STX', 1],
      ['IL-6 standard', 1],
      ['Anti-CD3', 1],
    ]);
  });

  it('offers a name holding a listed name only inside a longer word', () => {
    const protocol = protocolWith(['IL-21', 'DPBS', 'IL-2 + DPBS', 'Serum-free media', 'TNFα']);
    protocol.materials.items.push(
      material('m-il2', 'IL-2'),
      material('m-pbs', 'PBS'),
      material('m-serum', 'Serum'),
      material('m-tnf', 'TNF')
    );
    linkPlateNames(protocol);
    expect(plateNameOffers(protocol).map(offer => offer.name)).toEqual([
      'IL-21',
      'DPBS',
      'Serum-free media',
      'TNFα',
    ]);
  });

  it('leaves out names you ignored', () => {
    const [stx] = plateNameOffers(protocolWith(['STX']));
    const protocol = protocolWith(['STX', 'Anti-CD3'], [stx.key]);
    expect(plateNameOffers(protocol).map(offer => offer.name)).toEqual(['Anti-CD3']);
  });

  it('links a plate name to a listed material by putting the short name first', () => {
    const protocol = protocolWith(['STX']);
    linkPlateName(protocol, 'STX', 'm-stim');
    linkPlateNames(protocol);
    expect(materialNamed(protocol, 'STX')?.name).toBe('STX (Stim X description)');
    expect(plateNameOffers(protocol)).toEqual([]);
  });

  it('links without wrapping a name inside another', () => {
    const protocol = protocolWith(['SXT']);
    linkPlateName(protocol, 'STX', 'm-stim');
    linkPlateName(protocol, 'SXT', 'm-stim');
    expect(materialNamed(protocol, 'SXT')?.name).toBe('SXT (STX, Stim X description)');
  });
});

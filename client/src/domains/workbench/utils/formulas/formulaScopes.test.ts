import { boardKind } from '../terms/savedTerms';
import { termOfName } from '../terms/termLookup';
import { GENERAL } from '../values/valueNames';

import { calculateBoard, type BoardName } from './boardCalculation';
import {
  calculationSuggestions,
  formulaCompletions,
  calculationMaterial,
  formulaTextParts,
  linkNames,
  namesInFull,
  namesWithin,
  nameWithin,
  uniqueName,
} from './formulaScopes';

import type { MaterialItem } from '@odysseus/shared-schemas';

const material = (name: string): MaterialItem => ({
  id: name,
  group: 'bio',
  type: 'Cell line',
  name,
  shownFields: [],
  values: {},
  units: {},
  customFields: [],
  fieldLabels: {},
  isSetAside: false,
  recipe: [],
});

const OWNER_KEYS: ReadonlySet<string> = new Set(['raji', 'medium']);

const kindOf = (name: string, unit: string) => {
  const term = termOfName(name, unit, OWNER_KEYS);
  return boardKind(term, term?.of ?? GENERAL);
};

const value = (name: string, amount = '1', unit = ''): BoardName => ({
  kind: 'value',
  id: name,
  name,
  value: amount,
  unit,
  kindOf: kindOf(name, unit),
});

const raji = material('Raji');
const board = calculateBoard([
  value('Raji per well', '10000', 'cells'),
  value('Raji count', '1e6', 'cells/mL'),
  value('Raji viability', '0.9'),
  value('Wells used', '96'),
  value('Overage', '10', '%'),
]);

describe('formula scopes', () => {
  it('finds the material a calculation belongs to by its longest name prefix', () => {
    const rajiLuc = material('Raji Luc');
    expect(calculationMaterial('Raji Luc needed', [raji, rajiLuc])).toBe(rajiLuc);
    expect(calculationMaterial('Total volume', [raji])).toBeUndefined();
  });

  it('shortens a name inside its material and capitalizes the rest', () => {
    expect(nameWithin('Raji needed', raji)).toBe('Needed');
    expect(nameWithin('Wells used', raji)).toBe('Wells used');
  });

  it('leaves a leading Greek letter or a lowercase-first term like pH as it was written', () => {
    expect(nameWithin('Raji γδ fraction', raji)).toBe('γδ fraction');
    expect(nameWithin('Raji β-ME per well', raji)).toBe('β-ME per well');
    expect(nameWithin('Raji pH', raji)).toBe('pH');
    expect(nameWithin('Raji mRNA yield', raji)).toBe('mRNA yield');
  });

  it('round-trips an expression between short names and saved references', () => {
    const short = namesWithin('Raji per well × Wells used', board, raji);
    expect(short).toBe('Per well × Wells used');
    const saved = namesInFull(short, board, raji);
    expect(saved).toBe('{Raji per well|Raji per well} × {Wells used|Wells used}');
    expect(namesWithin(saved, board, raji)).toBe(short);
  });

  it('keeps the number a name pointed at when the formula is edited, even a removed one', () => {
    const saved = '{Raji per well|Raji per well} × {Old count|gone}';
    const edited = `${namesWithin(saved, board, raji)} + 1`;
    expect(edited).toBe('Per well × Old count + 1');
    expect(namesInFull(edited, board, raji, saved)).toBe(
      '{Raji per well|Raji per well} × {Old count|gone} + 1'
    );
  });

  it('suggests the usual cell calculations once their inputs exist', () => {
    expect(calculationSuggestions(board, raji)).toEqual([
      {
        label: 'Total needed',
        name: 'Raji total needed',
        formula: 'Raji per well × Wells used × (1 + Overage)',
      },
    ]);
  });

  it('finds the per-well cells and the extra under any accepted spelling', () => {
    const spelled = calculateBoard([
      value('Raji cells/well', '10000', 'cells'),
      value('Wells used', '96'),
      value('Extra (dead vol.)', '10', '%'),
      value('Raji extra (dead vol.)', '20', '%'),
    ]);
    expect(calculationSuggestions(spelled, raji)).toEqual([
      {
        label: 'Total needed',
        name: 'Raji total needed',
        formula: 'Raji cells/well × Wells used × (1 + Raji extra (dead vol.))',
      },
    ]);
  });

  it('adds up each container’s cells for a material in wells and tubes', () => {
    const count = (name: string, counted: number): BoardName => ({
      kind: 'count',
      id: name,
      name,
      count: counted,
      kindOf: kindOf(name, ''),
    });
    const split = calculateBoard([
      count('Raji wells', 24),
      count('Raji tubes', 6),
      value('Raji cells/well', '10000', 'cells'),
      value('Raji cells/tube', '500000', 'cells'),
      value('Extra (dead vol.)', '10', '%'),
    ]);
    expect(calculationSuggestions(split, raji)).toEqual([
      {
        label: 'Total needed',
        name: 'Raji total needed',
        formula:
          '(Raji cells/well × Raji wells + Raji cells/tube × Raji tubes) × (1 + Extra (dead vol.))',
      },
    ]);
  });

  it('does not treat a per-well mass as cells', () => {
    const medium = material('Medium');
    const masses = calculateBoard([
      value('Medium per well', '2', 'µg'),
      value('Medium count', '1e6', 'cells/mL'),
      value('Medium needed', '200', 'µg'),
      value('Wells used', '96'),
    ]);
    expect(calculationSuggestions(masses, medium)).toEqual([]);
  });

  it('numbers a name that is already taken', () => {
    expect(uniqueName(board, 'Overage')).toBe('Overage 2');
    expect(uniqueName(board, 'Mix')).toBe('Mix');
  });

  it('replaces the word typed after the last operator', () => {
    const [option] = formulaCompletions(board, undefined, 'Wells used × Raji pe', '');
    expect(option).toMatchObject({ name: 'Raji per well', start: 13 });
  });

  it('replaces a name from its start when it holds a hyphen or another sign', () => {
    const signed = calculateBoard([
      value('anti-CD3 conc.', '2', 'µg/mL'),
      value('CD4+ T cells', '3', 'cells'),
      value('CD28 conc.', '1', 'µg/mL'),
      value('Total', '9'),
      value('Total volume', '8', 'mL'),
      value('To take', '4', 'mL'),
    ]);
    const offered = (before: string) =>
      formulaCompletions(signed, undefined, before, '').map(({ name, start }) => [
        name,
        before.slice(0, start),
      ]);
    expect(offered('2 × anti-CD')).toEqual([
      ['anti-CD3 conc.', '2 × '],
      ['CD4+ T cells', '2 × anti-'],
      ['CD28 conc.', '2 × anti-'],
    ]);
    expect(offered('anti-CD con')[0]).toEqual(['anti-CD3 conc.', '']);
    expect(offered('CD4+ T')[0]).toEqual(['CD4+ T cells', '']);
    expect(offered('Total-Tot')).toEqual([
      ['Total', 'Total-'],
      ['Total volume', 'Total-'],
    ]);
    expect(offered('Total - To').every(([, kept]) => kept === 'Total - ')).toBe(true);
    expect(offered('anti-CD3 conc.')).toEqual([]);
  });

  it('completes by word starts, local names first, functions included', () => {
    const options = formulaCompletions(board, raji, 'pe', 'Raji needed');
    expect(options[0]).toMatchObject({ label: 'Per well', isLocal: true });
    expect(formulaCompletions(board, undefined, 'round u', '').map(option => option.label)).toEqual(
      ['round up']
    );
  });
});

describe('linking names', () => {
  it('leaves a unit word inside a number alone, even when a material has that name', () => {
    const cells: BoardName = {
      kind: 'item',
      id: 'm1',
      name: 'Cells',
      groupTitle: 'Materials',
      hint: '',
      label: '',
    };
    const typed = '1e6 cells × Wells';
    const linked = linkNames(typed, calculateBoard([cells, value('Wells', '10')]));
    expect(linked).toBe('1e6 cells × {Wells|Wells}');
    const total: BoardName = {
      kind: 'calculation',
      id: 't',
      name: 'Total',
      formula: linked,
      unit: '',
    };
    const result = calculateBoard([cells, value('Wells', '10'), total]).results.get('t');
    expect(result?.status === 'ok' && result.output.text).toBe('1.00E+7 cells');
    expect(
      formulaTextParts(typed, calculateBoard([cells, value('Wells', '10')]), undefined)
    ).toEqual([
      { text: '1e6 cells × ', isName: false },
      { text: 'Wells', isName: true },
    ]);
  });
});

describe('formula text parts', () => {
  it('marks names, short or full, and leaves the rest as typed', () => {
    const board = calculateBoard([
      value('Th17 cocktail volume made', '8', 'mL'),
      value('Th17 cocktail stock concentration', '8000', '×'),
    ]);
    expect(
      formulaTextParts('volume made ÷ Stock concentration × 4', board, material('Th17 cocktail'))
    ).toEqual([
      { text: 'volume made', isName: true },
      { text: ' ÷ ', isName: false },
      { text: 'Stock concentration', isName: true },
      { text: ' × 4', isName: false },
    ]);
  });
});

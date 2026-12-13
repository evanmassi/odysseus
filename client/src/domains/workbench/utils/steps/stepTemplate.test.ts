import { calculateBoard } from '../formulas/boardCalculation';

import { parseStepTemplate, splitProse, templateText } from './stepTemplate';

const board = calculateBoard([
  { kind: 'value', id: 'v1', name: 'Volume per well', value: '50', unit: 'µL' },
  {
    kind: 'item',
    id: 'i1',
    name: 'PBS',
    groupTitle: 'Media, buffers, & solutions',
    hint: '',
    label: 'Buffer',
  },
]);

describe('parseStepTemplate', () => {
  it('splits text, references and blanks', () => {
    expect(parseStepTemplate('Add {Volume per well} of ‹buffer› per well.')).toEqual([
      { kind: 'text', text: 'Add ' },
      { kind: 'reference', name: 'Volume per well' },
      { kind: 'text', text: ' of ' },
      { kind: 'blank', label: 'buffer' },
      { kind: 'text', text: ' per well.' },
    ]);
  });

  it('drops empty pieces around leading and adjacent tokens', () => {
    expect(parseStepTemplate('{PBS}{Volume per well}')).toEqual([
      { kind: 'reference', name: 'PBS' },
      { kind: 'reference', name: 'Volume per well' },
    ]);
  });

  it('leaves unmatched braces as text', () => {
    expect(parseStepTemplate('Mix {gently')).toEqual([{ kind: 'text', text: 'Mix {gently' }]);
  });

  it('reads a stray brace before a reference as text, as the board does', () => {
    expect(parseStepTemplate('Add {x 50 µL of {PBMC|ab12} now')).toEqual([
      { kind: 'text', text: 'Add {x 50 µL of ' },
      { kind: 'reference', name: 'PBMC', id: 'ab12' },
      { kind: 'text', text: ' now' },
    ]);
  });
});

describe('splitProse', () => {
  it('marks quantities and the opening verb', () => {
    expect(splitProse('Incubate for 30 min at 37 °C.', true)).toEqual([
      { kind: 'verb', text: 'Incubate' },
      { kind: 'plain', text: ' for ' },
      { kind: 'quantity', text: '30 min', unitKind: 'time' },
      { kind: 'plain', text: ' at ' },
      { kind: 'quantity', text: '37 °C', unitKind: 'temperature' },
      { kind: 'plain', text: '.' },
    ]);
  });

  it('marks a per-well amount as one quantity', () => {
    expect(splitProse('of 50 µL/well, 5 min', false)).toEqual([
      { kind: 'plain', text: 'of ' },
      { kind: 'quantity', text: '50 µL/well', unitKind: 'volume' },
      { kind: 'plain', text: ', ' },
      { kind: 'quantity', text: '5 min', unitKind: 'time' },
    ]);
  });

  it('marks verbs that start a later sentence but not mid-sentence words', () => {
    expect(splitProse('the plate. Wash it; read it', false)).toEqual([
      { kind: 'plain', text: 'the plate. ' },
      { kind: 'verb', text: 'Wash' },
      { kind: 'plain', text: ' it; ' },
      { kind: 'verb', text: 'read' },
      { kind: 'plain', text: ' it' },
    ]);
  });

  it('marks past-tense verbs, regular and irregular', () => {
    const verbs = (text: string) =>
      splitProse(text, true)
        .filter(piece => piece.kind === 'verb')
        .map(piece => piece.text);
    expect(verbs('Centrifuged 5 min. Spun again; pipetted off. Transferred it')).toEqual([
      'Centrifuged',
      'Spun',
      'pipetted',
      'Transferred',
    ]);
  });

  it('marks the waits and the verbs for making and detaching too', () => {
    const verbIn = (text: string) => splitProse(text, true).find(piece => piece.kind === 'verb');
    expect(verbIn('Make 10 mL of buffer.')).toEqual({ kind: 'verb', text: 'Make' });
    expect(verbIn('Left the plate on ice.')).toEqual({ kind: 'verb', text: 'Left' });
    expect(verbIn('Detached the cells.')).toEqual({ kind: 'verb', text: 'Detached' });
  });

  it('only treats a leading verb as one at the start of the step', () => {
    expect(splitProse('Add more', false)).toEqual([{ kind: 'plain', text: 'Add more' }]);
  });

  it('recognizes ratios and named conditions', () => {
    const quantities = splitProse('Dilute 1:1000 overnight on ice', true)
      .filter(piece => piece.kind === 'quantity')
      .map(piece => piece.text);
    expect(quantities).toEqual(['1:1000', 'overnight', 'on ice']);
  });

  it('knows what kind each amount is, whatever the spelling', () => {
    const kinds = splitProse('Spin 300 rcf 5 mins at 4C; add 10 ug/ml in 2 days.', true).flatMap(
      piece => (piece.kind === 'quantity' ? [[piece.text, piece.unitKind]] : [])
    );
    expect(kinds).toEqual([
      ['300 rcf', 'g-force'],
      ['5 mins', 'time'],
      ['4C', 'temperature'],
      ['10 ug/ml', 'mass-conc'],
      ['2 days', 'time'],
    ]);
  });
});

describe('templateText', () => {
  it('shows live values, item names, missing names and blanks', () => {
    expect(templateText('Add {volume per well} of {PBS} and {Nothing}, ‹time›.', board)).toBe(
      'Add 50 µL/well of PBS and Nothing, [time].'
    );
  });
});

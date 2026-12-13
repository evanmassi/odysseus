import { GENERAL } from '../values/valueNames';

import { calculateBoard, type BoardName, type WorkedOutGroup } from './boardCalculation';
import { calculationLayout, calculationSections } from './calculationSections';

import type { MaterialItem, ProtocolCalculations } from '@odysseus/shared-schemas';

const drug = {
  id: 'm-drug',
  name: 'Drug X (Sigma)',
  type: 'Drug or inhibitor',
  shownFields: [],
  values: {},
} as unknown as MaterialItem;

const prepGroup = (subject: string): WorkedOutGroup => ({
  key: `prep:${subject}`,
  subject,
  title: 'Dilution prep for Plate 1',
  settings: { type: 'dilutions' },
});

const names: BoardName[] = [
  {
    kind: 'value',
    id: 'stock',
    name: 'Drug X (Sigma) stock concentration',
    value: '10',
    unit: 'µM',
  },
  {
    kind: 'value',
    id: 'added',
    name: 'Drug X volume added',
    value: '20',
    unit: 'µL',
    workedOut: prepGroup('Drug X'),
  },
  {
    kind: 'calculation',
    id: 'transfer',
    name: 'Drug X transfer',
    formula: 'Drug X volume added × 2',
    unit: '',
    workedOut: prepGroup('Drug X'),
  },
  {
    kind: 'calculation',
    id: 'raji',
    name: 'Raji transfer',
    formula: '5 µL',
    unit: '',
    workedOut: prepGroup('Raji'),
  },
  { kind: 'calculation', id: 'own', name: 'Drug X (Sigma) needed', formula: '2 µL', unit: '' },
];

const calculations: ProtocolCalculations = {
  items: [{ id: 'own', name: 'Needed', materialId: 'm-drug', formula: '2 µL', unit: '' }],
};

describe('calculation sections', () => {
  const board = calculateBoard(names);

  it('puts the app math under its material, or under the treatment when it has no material', () => {
    const sections = calculationSections(calculations, [drug], board, 'Assay setup');
    expect(sections.map(section => [section.key, section.owner])).toEqual([
      [GENERAL, ''],
      ['m-drug', 'Drug X (Sigma)'],
      ['subject:raji', 'Raji'],
    ]);
    const [, drugSection] = sections;
    expect(drugSection.items.map(item => item.id)).toEqual(['own']);
    expect(drugSection.groups.map(view => view.lines.map(line => line.id))).toEqual([['transfer']]);
  });

  it('titles the whole-experiment section with the name the Values card gives it', () => {
    const sections = calculationSections(calculations, [drug], board, 'Bench setup');
    expect(sections.map(section => section.title)).toEqual([
      'Bench setup',
      'Drug X (Sigma)',
      'Raji',
    ]);
  });

  it('leaves out what only waits on a gap the same treatment already shows', () => {
    const gap = {
      kind: 'calculation' as const,
      id: 'raji-gap',
      name: 'Raji volume',
      formula: '',
      unit: '',
      problem: 'Needs a stain step',
      workedOut: { ...prepGroup('Raji'), key: 'stain:raji', title: 'Amount per well' },
    };
    const withKnockOn = calculateBoard([
      ...names,
      gap,
      {
        ...gap,
        id: 'raji-total',
        name: 'Raji total',
        formula: 'Raji volume * 2',
        problem: undefined,
      },
    ]);
    const sections = calculationSections(calculations, [drug], withKnockOn, 'Assay setup');
    expect(calculationLayout(sections, withKnockOn).missing).toEqual([
      { message: 'Needs a stain step', subjects: ['Raji'] },
    ]);
  });

  it('lays a group repeated across treatments out as one table and gathers what is missing', () => {
    const withGaps = calculateBoard([
      ...names,
      {
        kind: 'calculation',
        id: 'raji-gap',
        name: 'Raji volume',
        formula: '',
        unit: '',
        problem: 'Needs a stain step',
        workedOut: { ...prepGroup('Raji'), key: 'stain:raji', title: 'Amount per well' },
      },
    ]);
    const sections = calculationSections(calculations, [drug], withGaps, 'Assay setup');
    const { parts, missing } = calculationLayout(sections, withGaps);
    expect(missing).toEqual([{ message: 'Needs a stain step', subjects: ['Raji'] }]);
    expect(parts.map(part => part.kind)).toEqual(['table', 'section']);
    const [table, drugPart] = parts;
    expect(table.kind === 'table' && table.table).toMatchObject({
      title: 'Dilution prep for Plate 1',
      columns: ['Transfer'],
      rows: [
        { label: 'Drug X (Sigma)', lines: [{ id: 'transfer' }] },
        { label: 'Raji', lines: [{ id: 'raji' }] },
      ],
    });
    expect(drugPart.kind === 'section' && drugPart.section).toMatchObject({
      key: 'm-drug',
      groups: [],
    });
  });

  it('keeps the in-between lines of a group laid out as a table, where its warnings sit', () => {
    const inBetween = (subject: string): BoardName => ({
      kind: 'calculation',
      id: `${subject} needed`,
      name: `${subject} needed`,
      formula: '5 µL',
      unit: '',
      isIntermediate: true,
      workedOut: prepGroup(subject),
    });
    const withSteps = calculateBoard([...names, inBetween('Drug X'), inBetween('Raji')]);
    const sections = calculationSections(calculations, [drug], withSteps, 'Assay setup');
    const [table] = calculationLayout(sections, withSteps).parts;
    expect(table.kind === 'table' && table.table).toMatchObject({
      columns: ['Transfer'],
      rows: [
        { label: 'Drug X (Sigma)', lines: [{ id: 'transfer' }, { id: 'Drug X needed' }] },
        { label: 'Raji', lines: [{ id: 'raji' }, { id: 'Raji needed' }] },
      ],
    });
  });
});

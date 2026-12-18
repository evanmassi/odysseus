import { produce } from 'immer';

import { calculateBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { linkPlateNames } from '../materials/renameFollowing';
import { plateMapWith } from '../plateMap/fixtures/plateMaps';
import {
  diluteSeparately,
  diluteTogether,
  removeSeriesEverywhere,
  setPrepSetting,
} from '../plateMap/seriesEdits';
import { keepRecognizedTerms } from '../terms/savedTerms';

import { dilutionGroups } from './dilutionGroups';
import { dilutionPrep } from './dilutionPrep';

import type { MaterialItem, Protocol } from '@odysseus/shared-schemas';

const drug = (name: string, stock: string, unit: string) =>
  ({
    id: name,
    group: 'chem',
    type: 'Drug or inhibitor',
    name,
    shownFields: ['stock-concentration'],
    values: { 'stock-concentration': stock },
    units: { 'stock-concentration': unit },
    customFields: [],
    fieldLabels: {},
    isSetAside: false,
    recipe: [],
  }) as MaterialItem;

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F'];
const POINTS = 7;

type Painting = (row: string, step: number) => number | undefined;

const lined: Painting = (_, step) => step;

function protocolWith(paintA2: Painting = lined, a2 = { top: '10', unit: 'µM', factor: '3' }) {
  const samples = Object.fromEntries(
    ROWS.flatMap(row =>
      Array.from({ length: POINTS }, (_, step) => {
        const a2Point = paintA2(row, step);
        return [
          `p:${row}${step + 1}`,
          {
            a1: { valueId: 'a1', seriesId: 'sA1', seriesPoint: step },
            ...(a2Point !== undefined && {
              a2: { valueId: 'a2', seriesId: 'sA2', seriesPoint: a2Point },
            }),
          },
        ];
      })
    )
  );
  const protocol = {
    pages: [{ id: 'page', name: 'Setup', steps: [] }],
    materials: {
      items: [drug('Drug A1', '10', 'mM'), drug('Drug A2', '5', 'mM'), drug('Drug B', '2', 'mM')],
      customGroups: [],
    },
    values: {
      items: [
        { id: 'total', name: 'Total well vol.', value: '200', unit: 'µL' },
        { id: 'volume', name: 'Dilution vol./well', value: '50', unit: 'µL' },
        { id: 'extra', name: 'Extra (dead vol.)', value: '10', unit: '%' },
      ],
      rows: [],
    },
    calculations: { items: [] },
    series: {
      sA1: { top: '10', unit: 'µM', dilutionFactor: '3' },
      sA2: { top: a2.top, unit: a2.unit, dilutionFactor: a2.factor },
    },
    plateMaps: [
      plateMapWith({
        title: 'Assay plate',
        plates: [{ id: 'p', labware: '96', name: '' }],
        lines: [
          { id: 'a1', name: '', role: 'auto', values: [{ id: 'a1', text: 'Drug A1' }] },
          { id: 'a2', name: '', role: 'auto', values: [{ id: 'a2', text: 'Drug A2' }] },
        ],
        samples,
      }),
    ],
    controls: [],
    flowCytometryPanels: [],
    notes: [],
    cards: [
      { id: 'materials', type: 'materials', page: 'page', x: 0, y: 0, w: 12, h: 4 },
      { id: 'map-card', type: 'plateMap', page: 'page', shows: 'map', side: 'assay' },
      { id: 'values', type: 'values', page: 'page', x: 0, y: 4, w: 6, h: 6 },
    ],
    diluent: '',
  } as unknown as Protocol;
  linkPlateNames(protocol);
  keepRecognizedTerms(protocol);
  return protocol;
}

const together = (protocol: Protocol) =>
  produce(protocol, draft => diluteTogether(draft, 'sA2', 'sA1'));

const boardOf = (protocol: Protocol) => calculateBoard(collectBoardNames(protocol));

const groupsOf = (protocol: Protocol) => dilutionGroups(protocol, boardOf(protocol));

const answer = (protocol: Protocol, name: string) => {
  const board = boardOf(protocol);
  const entry = board.names.get(name.toLowerCase());
  const result = entry && board.results.get(entry.id);
  return result?.status === 'ok' ? result.output.text : `no answer for ${name}`;
};

describe('drugs in the same wells', () => {
  it('keeps each drug on its own until they are diluted together, saying they share wells', () => {
    const groups = groupsOf(protocolWith());
    expect(groups.map(group => group.subject)).toEqual(['Drug A1', 'Drug A2']);
    expect(groups.map(group => group.partners.map(run => run.subject))).toEqual([
      ['Drug A2'],
      ['Drug A1'],
    ]);
  });

  it('makes drugs diluted together one dilution, the first made leading', () => {
    const [group, ...rest] = groupsOf(together(protocolWith()));
    expect(rest).toEqual([]);
    expect(group.subject).toBe('Drug A1 + Drug A2');
    expect(group.key).toBe('sA1');
    expect(group.seriesIds).toEqual(['sA1', 'sA2']);
    expect(group.partners).toEqual([]);
    expect(group.issue).toBeUndefined();
  });

  it('only says drugs share wells when each well holds both at the same step and dil. factor', () => {
    const offset = protocolWith((_, step) => (step + 1) % POINTS);
    const fewer = protocolWith((row, step) => (row === 'F' ? undefined : step));
    const otherFactor = protocolWith(lined, { top: '10', unit: 'µM', factor: '2' });
    for (const protocol of [offset, fewer, otherFactor]) {
      expect(groupsOf(protocol).flatMap(group => group.partners)).toEqual([]);
    }
  });

  it('works drugs out apart, and says why, when their wells no longer match', () => {
    const groups = groupsOf(
      together(protocolWith((row, step) => (row === 'F' ? undefined : step)))
    );
    expect(groups.map(group => group.subject)).toEqual(['Drug A1', 'Drug A2']);
    expect(groups.map(group => group.issue)).toEqual([
      'Saved to dilute together with Drug A2, but they are no longer in the same wells at the same steps, so each is worked out on its own.',
      'Saved to dilute together with Drug A1, but they are no longer in the same wells at the same steps, so each is worked out on its own.',
    ]);
    const otherFactor = together(protocolWith(lined, { top: '10', unit: 'µM', factor: '2' }));
    expect(groupsOf(otherFactor)[0].issue).toBe(
      'Saved to dilute together with Drug A2, but their dil. factors differ, so each is worked out on its own.'
    );
  });
});

describe('the math of drugs diluted together', () => {
  it('makes one top tube from both stocks and carries it down once', () => {
    const protocol = together(protocolWith());
    expect(answer(protocol, 'Drug A1 + Drug A2 working strength')).toBe('4×');
    expect(answer(protocol, 'Drug A1 + Drug A2 vol. needed')).toBe('330 µL');
    expect(answer(protocol, 'Drug A1 + Drug A2 transfer')).toBe('165 µL');
    expect(answer(protocol, 'Drug A1 + Drug A2 diluent per point')).toBe('330 µL');
    expect(answer(protocol, 'Drug A1 + Drug A2 top vol.')).toBe('495 µL');
    expect(answer(protocol, 'Drug A1 top working conc.')).toBe('40 µM');
    expect(answer(protocol, 'Drug A2 top working conc.')).toBe('40 µM');
    expect(answer(protocol, 'Drug A1 stock to take')).toBe('1.98 µL');
    expect(answer(protocol, 'Drug A2 stock to take')).toBe('3.96 µL');
    expect(answer(protocol, 'Drug A1 + Drug A2 diluent in top')).toBe('489 µL');
    expect(answer(protocol, 'Drug A1 + Drug A2 diluent total')).toBe('2.47 mL');
  });

  it('takes each stock for its own top conc.', () => {
    const protocol = together(protocolWith(lined, { top: '2', unit: 'µM', factor: '3' }));
    expect(answer(protocol, 'Drug A2 top working conc.')).toBe('8 µM');
    expect(answer(protocol, 'Drug A2 stock to take')).toBe('0.792 µL');
    expect(answer(protocol, 'Drug A1 + Drug A2 diluent in top')).toBe('492 µL');
  });

  it('shows each drug in every tube and both stocks in the top', () => {
    const protocol = together(protocolWith(lined, { top: '2', unit: 'µM', factor: '3' }));
    const board = boardOf(protocol);
    const prep = dilutionPrep(dilutionGroups(protocol, board)[0], protocol, board, 'RPMI');
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.summary).toBe('10 µM + 2 µM · 1:3 · 7 points');
    expect(prep.drugs.map(each => [each.subject, each.stockText])).toEqual([
      ['Drug A1', '1.98 µL'],
      ['Drug A2', '0.792 µL'],
    ]);
    expect(prep.points.slice(0, 2).map(point => point.drugs.map(each => each.final))).toEqual([
      ['10 µM', '2 µM'],
      ['3.33 µM', '667 nM'],
    ]);
    expect(prep.notes[0]).toEqual([
      'Top',
      '495 µL (1.98 µL Drug A1 stock + 0.792 µL Drug A2 stock + 492 µL RPMI)',
    ]);
  });

  it('says so when the stocks together are more than the top tube holds', () => {
    const protocol = together(
      produce(protocolWith(), draft => {
        draft.materials.items[0].values['stock-concentration'] = '0.05';
        draft.materials.items[1].values['stock-concentration'] = '0.1';
      })
    );
    const board = boardOf(protocol);
    const prep = dilutionPrep(dilutionGroups(protocol, board)[0], protocol, board, 'RPMI');
    if (prep.kind !== 'ready') throw new Error(prep.problem);
    expect(prep.warnings.map(warning => warning.text)).toEqual([
      'The Drug A1 and Drug A2 stocks together are more than the top tube holds (594 µL in 495 µL).',
    ]);
  });
});

describe('diluting together and apart', () => {
  it('saves the later drug as diluted with the first made, sharing its prep settings', () => {
    const protocol = produce(protocolWith(), draft => {
      draft.series['sA1'] = { ...draft.series['sA1'], prep: { diluent: 'PBS', roundTo: '10' } };
    });
    const joined = produce(protocol, draft => diluteTogether(draft, 'sA1', 'sA2'));
    expect(joined.series['sA2']).toMatchObject({
      togetherWith: 'sA1',
      prep: { diluent: 'PBS', roundTo: '10' },
    });
    expect(joined.series['sA1']).not.toHaveProperty('togetherWith');
    for (const fromEither of ['sA1', 'sA2']) {
      const apart = produce(joined, draft => diluteSeparately(draft, fromEither));
      expect(apart.series['sA2']).not.toHaveProperty('togetherWith');
      expect(apart.series['sA2']).toMatchObject({ prep: { diluent: 'PBS', roundTo: '10' } });
    }
  });

  it('keeps one diluent and Round to for drugs saved together, even while their wells differ', () => {
    const broken = together(protocolWith((row, step) => (row === 'F' ? undefined : step)));
    for (const [edited, other] of [
      ['sA1', 'sA2'],
      ['sA2', 'sA1'],
    ]) {
      const set = produce(broken, draft => {
        setPrepSetting(draft, edited, 'diluent', 'PBS');
        setPrepSetting(draft, edited, 'roundTo', '10');
      });
      expect(set.series[other]).toMatchObject({ prep: { diluent: 'PBS', roundTo: '10' } });
    }
  });

  it('joins a third drug, or a whole other group, to the drugs already diluted together', () => {
    const protocol = produce(together(protocolWith()), draft => {
      draft.series['sB'] = { top: '1', unit: 'µM', dilutionFactor: '3' };
      draft.series['sC'] = { top: '1', unit: 'µM', dilutionFactor: '3', togetherWith: 'sB' };
    });
    const joined = produce(protocol, draft => diluteTogether(draft, 'sB', 'sA2'));
    expect(['sA2', 'sB', 'sC'].map(id => joined.series[id])).toEqual([
      expect.objectContaining({ togetherWith: 'sA1' }),
      expect.objectContaining({ togetherWith: 'sA1' }),
      expect.objectContaining({ togetherWith: 'sA1' }),
    ]);
  });

  it('lets go of a removed drug, leaving the others diluted together', () => {
    const three = produce(together(protocolWith()), draft => {
      draft.series['sB'] = { top: '1', unit: 'µM', dilutionFactor: '3', togetherWith: 'sA1' };
    });
    const removed = produce(three, draft => removeSeriesEverywhere(draft, ['sA1']));
    expect(removed.series['sA2']).not.toHaveProperty('togetherWith');
    expect(removed.series['sB']).toMatchObject({ togetherWith: 'sA2' });
  });
});

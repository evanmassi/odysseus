import { calculateBoard } from '../formulas/boardCalculation';
import { groupStepsBySection } from '../steps/stepOutline';

import { flowDiagramLayout } from './flowDiagramLayout';
import { flowDiagramModel, type FlowDiagramStep } from './flowDiagramModel';
import { splitGoneNames } from './goneNames';

import type { ProtocolStep } from '@odysseus/shared-schemas';

let nextId = 0;
const section = (text: string): ProtocolStep => ({ id: `s${nextId++}`, kind: 'section', text });
const step = (text: string, level: 1 | 2 | 3 = 1, isMeanwhile = false): ProtocolStep => ({
  id: `p${nextId++}`,
  kind: 'step',
  level,
  text,
  isMeanwhile,
});

const STAINING = [
  section('Prepare cells'),
  step('Thaw PBMCs in a 37 °C water bath for 2 min.'),
  step('Wash in 10 mL R10 and spin at 300 ×g for 5 min.'),
  step('Rest the cells 1 h at 37 °C.'),
  step('Count cells and resuspend at 1×10⁶ cells/mL.'),
  step('Mix 10 µL cells with 10 µL trypan blue.', 2),
  step('Make up the surface stain cocktail and keep it on ice.', 1, true),
  section('Stain'),
  step('Block with 50 µL Fc block for 10 min at room temperature.'),
  step('Add 50 µL surface cocktail and incubate {Stain time} at 4 °C in the dark.'),
  step('Wash twice with 200 µL FACS buffer.'),
  step('Leave the plate at 4 °C overnight.'),
];

const board = calculateBoard([
  { kind: 'value', id: 'stain', name: 'Stain time', value: '30', unit: 'min' },
]);
const model = flowDiagramModel(STAINING, board);
const boxNamed = (number: string) => model.boxes.find(box => box.step.number === number)!;
const NOT_MEASURED = new Map<string, number>();
const rowsOf = (shown: FlowDiagramStep) => shown.actions.map(action => [action.verb, action.text]);
const settingsOf = (shown: FlowDiagramStep) =>
  shown.actions.map(action => action.settings.map(setting => setting.label));

describe('the flow diagram model', () => {
  it('draws a step that only waits on the arrow, keeping its number', () => {
    expect(model.boxes.map(box => box.step.number)).toEqual(['1', '2', '4', '6', '7', '8', '9']);
    expect(boxNamed('2').waitsAfter).toEqual([
      {
        stepId: STAINING[3].id,
        number: '3',
        verb: 'Rest',
        hasOwnBox: false,
        time: { label: '1 h', minutes: 60, isOvernight: false },
        conditions: ['37 °C'],
      },
    ]);
  });

  it('moves the wait after an action onto the arrow, read from a name', () => {
    const add = boxNamed('7');
    expect(rowsOf(add.step)).toEqual([['Add', '50 µL surface cocktail.']]);
    expect(add.waitsAfter[0]).toMatchObject({
      stepId: add.step.id,
      number: '7',
      hasOwnBox: true,
      time: { label: '30 min' },
      conditions: ['4 °C', 'dark'],
    });
  });

  it('keeps a last wait as a box, since nothing follows it', () => {
    const leave = boxNamed('9');
    expect(rowsOf(leave.step)).toEqual([['Leave', 'the plate.']]);
    expect(settingsOf(leave.step)).toEqual([['overnight', '4 °C']]);
    expect(leave.step.actions[0].look.picture).toBe('fridge');
  });

  it('keeps the wait in the box of a last step that acts and then waits', () => {
    const ending = flowDiagramModel(
      [step('Spin at 300 ×g for 5 min.'), step('Add 50 µL stain and incubate 30 min at 4 °C.')],
      calculateBoard([])
    );
    expect(rowsOf(ending.boxes[1].step)).toEqual([['Add', '50 µL stain and incubate.']]);
    expect(settingsOf(ending.boxes[1].step)).toEqual([['30 min', '4 °C']]);
  });

  it('folds sub-steps and hangs steps that run during another under it', () => {
    const count = boxNamed('4');
    expect(count.step.subSteps).toEqual([
      {
        id: STAINING[5].id,
        number: 'a',
        verb: 'Mix',
        text: '10 µL cells with 10 µL trypan blue.',
        goneNames: [],
        kind: 'handle',
        subSteps: [],
      },
    ]);
    expect(count.step.during.map(during => during.actions[0].verb)).toEqual(['Make up']);
    expect(count.step.during[0].actions[0].look.picture).toBe('iceBucket');
  });

  it('nests a sub-sub-step under the sub-step before it', () => {
    const nested = flowDiagramModel(
      [
        step('Count cells.'),
        step('Mix 10 µL cells with trypan blue.', 2),
        step('Pipette up and down five times.', 3),
        step('Load 10 µL into the slide.', 2),
      ],
      calculateBoard([])
    );
    const outline = nested.boxes[0].step.subSteps.map(sub => [
      sub.number,
      sub.subSteps.map(child => child.number),
    ]);
    expect(outline).toEqual([
      ['a', ['i']],
      ['b', []],
    ]);
  });

  it('lists every whole step in protocol order for moving through them', () => {
    const wholeSteps = STAINING.filter(entry => entry.kind === 'step' && entry.level === 1);
    expect(model.stepOrder).toEqual(wholeSteps.map(entry => entry.id));
    expect(model.stepOrder).toContain(STAINING[3].id);
    expect(model.stepOrder).not.toContain(STAINING[5].id);
  });

  it('counts steps and adds up time per section', () => {
    expect(
      model.sections.map(({ numeral, stepCount, minutes }) => [numeral, stepCount, minutes])
    ).toEqual([
      ['I', 5, 67],
      ['II', 4, 40],
    ]);
    expect(model.isOvernight).toBe(true);
  });

  it('counts a section’s numbered steps the way Procedure does', () => {
    expect(model.sections.map(shown => shown.stepCount)).toEqual(
      groupStepsBySection(STAINING).map(group => group.stepCount)
    );
  });

  it('keeps a section made only of waits as boxes, so its frame shows', () => {
    const waiting = flowDiagramModel(
      [
        section('Coat'),
        step('Add 100 µL capture antibody.'),
        section('Overnight'),
        step('Incubate overnight at 4 °C.'),
        step('Rest 30 min at RT.'),
        section('Detect'),
        step('Wash three times.'),
        step('Incubate 1 h at RT.'),
        step('Read the plate.'),
      ],
      calculateBoard([])
    );
    expect(waiting.boxes.map(box => [box.step.number, box.sectionIndex])).toEqual([
      ['1', 0],
      ['2', 1],
      ['3', 1],
      ['4', 2],
      ['6', 2],
    ]);
    const layout = flowDiagramLayout(waiting, 2000, NOT_MEASURED);
    expect(layout.frames.map(frame => frame.sectionIndex)).toEqual([0, 1, 2]);
  });

  it('keeps a section made only of meanwhile steps as boxes, so its frame shows', () => {
    const steps = [
      section('Stain'),
      step('Spin at 300 ×g for 5 min.'),
      section('Meanwhile'),
      step('Warm the medium for 20 min.', 1, true),
      step('Keep it out of the light.', 2),
      step('Label the tubes.', 1, true),
      section('Wash'),
      step('Coat the plate.', 1, true),
      step('Wash three times.'),
    ];
    const meanwhile = flowDiagramModel(steps, calculateBoard([]));
    expect(
      meanwhile.boxes.map(box => [
        box.step.number,
        box.sectionIndex,
        box.step.subSteps.length,
        box.step.during.map(during => during.number),
      ])
    ).toEqual([
      ['1', 0, 0, ['4']],
      ['2', 1, 1, []],
      ['3', 1, 0, []],
      ['5', 2, 0, []],
    ]);
    const layout = flowDiagramLayout(meanwhile, 2000, NOT_MEASURED);
    expect(layout.frames.map(frame => frame.sectionIndex)).toEqual([0, 1, 2]);
    expect(meanwhile.minutes).toBe(5);
  });

  it('never reads a verb or a time out of a name that is gone', () => {
    const setAside = calculateBoard([
      {
        kind: 'item',
        id: 'kit',
        name: 'Spin 5 min kit',
        groupTitle: '',
        hint: '',
        label: '',
        isSetAside: true,
      },
    ]);
    const [first, second] = flowDiagramModel(
      [step('{Spin 5 min kit|kit} at 4 °C.'), step('Add{Spin 5 min kit|kit} and {EDTA|gone}.')],
      setAside
    ).boxes.map(box => box.step);
    expect(first.actions.map(action => action.verb)).toEqual([undefined]);
    expect(settingsOf(first)).toEqual([['4 °C']]);
    expect(second.actions.map(action => action.verb)).toEqual([undefined]);
    expect(
      splitGoneNames({ text: second.actions[0].text, goneNames: second.goneNames }).map(part =>
        typeof part === 'string' ? part : [part.text, part.label]
      )
    ).toEqual([
      'Add',
      ['Spin 5 min kit', 'Set aside in Materials'],
      ' and ',
      ['EDTA', 'was removed'],
      '.',
    ]);
  });

  it('adds up every part of a time written in parts', () => {
    const parts = flowDiagramModel(
      [step('Rest the cells 1 h 30 min at 37 °C.'), step('Spin at 300 ×g for 5 min.')],
      board
    );
    expect(parts.sections[0].minutes).toBe(95);
    expect(parts.minutes).toBe(95);
  });
});

describe('steps with more than one action', () => {
  const several = flowDiagramModel(
    [
      step('Dilute 10 µL cells 1:1 in trypan blue; counted on the hemocytometer.'),
      step('Add 100 µL substrate; incubate 10 min at RT.'),
      step('PBMCs from the freezer; thawed in the water bath.'),
      step('Spin at 300 ×g for 5 min and pour off the medium.'),
      step('Add 100 µL substrate, shake 2 min, then incubate 10 min at RT.'),
    ],
    calculateBoard([])
  );
  const [dilute, add, thaw, spin, shake] = several.boxes.map(box => box.step);

  it('gives each action Procedure styles its own row with its own words, in order', () => {
    expect(rowsOf(dilute)).toEqual([
      ['Dilute', '10 µL cells 1:1 in trypan blue'],
      ['counted', 'on the hemocytometer.'],
    ]);
    expect(dilute.actions.map(action => action.look)).toEqual([
      { kind: 'handle', picture: 'dilute' },
      { kind: 'measure', picture: 'hemocytometer' },
    ]);
  });

  it('starts a row at a known action after "and" or "then"', () => {
    const [wash, add] = flowDiagramModel(
      [
        step('Wash in 10 mL R10 and centrifuge at 300 ×g, 5 min, 4 °C.'),
        step('Add PBS and medium, then vortex briefly.'),
      ],
      calculateBoard([])
    ).boxes.map(box => box.step);
    expect(rowsOf(wash)).toEqual([
      ['Wash', 'in 10 mL R10'],
      ['centrifuge', ''],
    ]);
    expect(settingsOf(wash)).toEqual([[], ['300 × g', '5 min', '4 °C']]);
    expect(rowsOf(add)).toEqual([
      ['Add', 'PBS and medium'],
      ['vortex', 'briefly.'],
    ]);
  });

  it('keeps an action with the same picture in the row before it', () => {
    const wash = flowDiagramModel([step('Wash in PBS; rinse twice.')], calculateBoard([])).boxes[0]
      .step;
    expect(rowsOf(wash)).toEqual([['Wash', 'in PBS; rinse twice.']]);
  });

  it('leaves a wait after a semicolon to the arrow, not a second picture', () => {
    expect(rowsOf(add)).toEqual([['Add', '100 µL substrate.']]);
    expect(several.boxes[1].waitsAfter[0]).toMatchObject({
      time: { label: '10 min' },
      conditions: ['RT'],
    });
  });

  it('heads a box with every verb Procedure marks, keeping its time', () => {
    const { boxes, minutes } = flowDiagramModel(
      [
        step('Sonicate for 30 s.'),
        step('Replace the medium.'),
        step('Add 50 µL of TMB and develop for 10 min.'),
      ],
      calculateBoard([])
    );
    expect(boxes.map(box => rowsOf(box.step))).toEqual([
      [['Sonicate', '']],
      [['Replace', 'the medium.']],
      [
        ['Add', '50 µL of TMB'],
        ['develop', ''],
      ],
    ]);
    expect(settingsOf(boxes[2].step)).toEqual([[], ['10 min']]);
    expect(minutes).toBe(10.5);
  });

  it('keeps "set aside" with the action before it', () => {
    const { boxes } = flowDiagramModel([step('Spin and set aside.')], calculateBoard([]));
    expect(rowsOf(boxes[0].step)).toEqual([['Spin', 'and set aside.']]);
  });

  it('uses a later action instead of the fallback when the step opens without a verb', () => {
    expect(rowsOf(thaw)).toEqual([
      [undefined, 'PBMCs from the freezer; thawed in the water bath.'],
    ]);
    expect(thaw.actions[0].look.picture).toBe('waterBath');
  });

  it('lifts a spin’s speed and time onto its settings line', () => {
    expect(rowsOf(spin)).toEqual([['Spin', 'and pour off the medium.']]);
    expect(settingsOf(spin)).toEqual([['300 × g', '5 min']]);
  });

  it('keeps the time of an action when its wait moves to the arrow', () => {
    expect(rowsOf(shake)).toEqual([
      ['Add', '100 µL substrate, shake 2 min, then incubate 10 min at RT.'],
    ]);
    expect(several.boxes[4].waitsAfter).toEqual([]);
    expect(several.sections[0].minutes).toBe(10 + 5 + 2 + 10);
  });

  it('gives a two-action box one more row of height, not more width', () => {
    const layout = flowDiagramLayout(several, 400, NOT_MEASURED);
    expect(layout.steps.map(placed => placed.height)).toEqual([130, 70, 70, 70, 70]);
    expect(new Set(layout.steps.map(placed => placed.width)).size).toBe(1);
  });
});

describe('the flow diagram layout', () => {
  it('sizes boxes to their measured text and lines a row up on its tallest box', () => {
    const measured = new Map([[STAINING[2].id, 150]]);
    const layout = flowDiagramLayout(model, 2000, measured);
    const firstRow = layout.steps.filter(
      placed => !placed.duringOf && placed.y === layout.steps[0].y
    );
    expect(firstRow.map(placed => [placed.step.number, placed.height])).toEqual([
      ['1', 164],
      ['2', 164],
      ['4', 164],
    ]);
  });

  it('widens every box alike to fill the fullest row, up to a cap', () => {
    const wide = flowDiagramLayout(model, 2000, NOT_MEASURED);
    expect(new Set(wide.steps.map(placed => placed.width))).toEqual(new Set([340]));
    const snug = flowDiagramLayout(model, 1100, NOT_MEASURED);
    const [snugWidth] = new Set(snug.steps.map(placed => placed.width));
    expect(snugWidth).toBeGreaterThan(236);
    expect(Math.max(...snug.steps.map(placed => placed.x + placed.width))).toBeLessThanOrEqual(
      1090
    );
  });

  it('starts every section on its own row', () => {
    const layout = flowDiagramLayout(model, 2000, NOT_MEASURED);
    expect(layout.frames.map(frame => [frame.sectionIndex, frame.isContinued])).toEqual([
      [0, false],
      [1, false],
    ]);
  });

  it('wraps a long section and marks the next row as continued', () => {
    const layout = flowDiagramLayout(model, 600, NOT_MEASURED);
    expect(
      layout.frames.filter(frame => frame.sectionIndex === 1).map(frame => frame.isContinued)
    ).toEqual([false, true, true]);
  });

  it('stacks each section in one column when two steps do not fit side by side', () => {
    const layout = flowDiagramLayout(model, 400, NOT_MEASURED);
    expect(layout.frames.map(frame => [frame.sectionIndex, frame.isContinued])).toEqual([
      [0, false],
      [1, false],
    ]);
    expect(new Set(layout.steps.map(placed => placed.x))).toEqual(new Set([26]));
  });

  it('puts the waits on the arrow they belong to', () => {
    const layout = flowDiagramLayout(model, 2000, NOT_MEASURED);
    expect(
      layout.arrows.filter(arrow => arrow.waits.length).map(arrow => arrow.waits[0].time.label)
    ).toEqual(['1 h', '10 min', '30 min']);
  });

  describe('around a wait label taller than one line', () => {
    const WAIT_LABEL_HEIGHT = 96;
    const waiting = flowDiagramModel(
      [
        step('Add 50 µL stain and incubate 30 min at 4 °C in the dark.'),
        step('Rest 1 h at 37 °C, shaking.'),
        step('Wash cells.'),
        section('Read'),
        step('Add 50 µL fixative and incubate 20 min at 4 °C in the dark.'),
        step('Count cells.'),
      ],
      calculateBoard([])
    );
    const withWaitLabels = (width: number) => {
      const { arrows } = flowDiagramLayout(waiting, width, NOT_MEASURED);
      const measured = new Map(arrows.map(arrow => [arrow.labelId, WAIT_LABEL_HEIGHT]));
      return flowDiagramLayout(waiting, width, measured);
    };

    it('keeps it between the two boxes beside it', () => {
      const { arrows, steps } = withWaitLabels(1100);
      const [arrow] = arrows;
      const [add, wash] = steps;
      expect(arrow.labelX - arrow.labelWidth / 2).toBeGreaterThan(add.x + add.width);
      expect(arrow.labelX + arrow.labelWidth / 2).toBeLessThan(wash.x);
      expect(add.height).toBeGreaterThanOrEqual(WAIT_LABEL_HEIGHT);
    });

    it.each([1100, 600, 400, 260])('never runs under a box or off a %i px card', width => {
      const { arrows, steps } = withWaitLabels(width);
      for (const { waits, labelX, labelY, labelWidth, labelAnchor } of arrows) {
        if (!waits.length) continue;
        const left = labelAnchor === 'start' ? labelX : labelX - labelWidth / 2;
        const top = labelY - WAIT_LABEL_HEIGHT / 2;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(left + labelWidth).toBeLessThanOrEqual(width);
        const covered = steps.filter(
          box =>
            left < box.x + box.width &&
            box.x < left + labelWidth &&
            top < box.y + box.height &&
            box.y < top + WAIT_LABEL_HEIGHT
        );
        expect(covered.map(box => box.step.number)).toEqual([]);
      }
    });
  });
});

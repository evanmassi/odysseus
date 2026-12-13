import { stepNumbers } from '../steps/stepNumbering';
import { groupStepsBySection } from '../steps/stepOutline';
import { stepVerbBase } from '../steps/stepVerbs';

import { hasGoneName, markGoneNames, type MarkedText } from './goneNames';
import {
  actionProse,
  isFlowDiagramVerb,
  leadVerb,
  stepLook,
  type StepKind,
  type StepLook,
} from './stepKinds';
import { splitStepSettings, type StepSetting } from './stepSettings';
import { splitStepWait, stepTime, type StepTime, type StepWait } from './stepWaits';

import type { SolvedBoard } from '../formulas/boardCalculation';
import type { ProtocolStep } from '@odysseus/shared-schemas';

export interface FlowDiagramSubStep {
  id: string;
  number: string;
  verb: string | undefined;
  text: string;
  goneNames: MarkedText['goneNames'];
  kind: StepKind;
  subSteps: FlowDiagramSubStep[];
}

export interface FlowDiagramAction {
  verb: string | undefined;
  text: string;
  settings: StepSetting[];
  look: StepLook;
}

export interface FlowDiagramStep {
  id: string;
  number: string;
  fullText: string;
  goneNames: MarkedText['goneNames'];
  actions: FlowDiagramAction[];
  kind: StepKind;
  subSteps: FlowDiagramSubStep[];
  during: FlowDiagramStep[];
}

export interface FlowDiagramWait {
  stepId: string;
  number: string;
  verb: string | undefined;
  hasOwnBox: boolean;
  time: StepTime;
  conditions: string[];
}

export interface FlowDiagramSection {
  numeral: string | undefined;
  title: string;
  stepCount: number;
  minutes: number;
  isOvernight: boolean;
}

export interface FlowDiagramBox {
  step: FlowDiagramStep;
  sectionIndex: number;
  waitsAfter: FlowDiagramWait[];
}

export interface FlowDiagramModel {
  sections: FlowDiagramSection[];
  boxes: FlowDiagramBox[];
  stepOrder: string[];
  minutes: number;
  isOvernight: boolean;
}

interface MainStep {
  step: FlowDiagramStep;
  sectionIndex: number;
  split: { action: string | undefined; wait: StepWait | undefined };
}

function headline(text: string): { verb: string | undefined; base: string; text: string } {
  const words = text.trim().split(/\s+/);
  const { base, wordCount } = leadVerb(text);
  const verb = words.slice(0, wordCount).join(' ');
  if (!isFlowDiagramVerb(base) || hasGoneName(verb)) return { verb: undefined, base, text };
  return {
    verb,
    base,
    text: words.slice(wordCount).join(' '),
  };
}

const MAX_ACTIONS = 2;

const pictureLook = (verb: string) => stepLook(stepVerbBase(verb) ?? verb.toLowerCase(), '');

const clauseEnd = (text: string) => text.trim().replace(/(?:[\s,;.]|\band\b|\bthen\b)+$/, '');

type UnsetAction = Omit<FlowDiagramAction, 'settings'>;

const withSettings = (action: UnsetAction): FlowDiagramAction => ({
  ...action,
  ...splitStepSettings(action.text),
});

function flowDiagramActions(shownText: string, fullText: string): FlowDiagramAction[] {
  return actionsOf(shownText, fullText).map(withSettings);
}

function actionsOf(shownText: string, fullText: string): UnsetAction[] {
  const { verb, base, text } = headline(shownText);
  if (!verb) {
    const later = actionProse(shownText, false).find(
      piece => piece.kind === 'verb' && pictureLook(piece.text).kind !== 'wait'
    );
    const look = later ? pictureLook(later.text) : stepLook(undefined, fullText);
    return [{ verb: undefined, text: shownText, look }];
  }
  const actions: UnsetAction[] = [{ verb, text: '', look: stepLook(base, fullText) }];
  let clause = '';
  for (const piece of actionProse(text, false)) {
    const look = piece.kind === 'verb' ? pictureLook(piece.text) : undefined;
    const startsAction =
      look &&
      look.kind !== 'wait' &&
      actions.length < MAX_ACTIONS &&
      !actions.some(action => action.look.picture === look.picture);
    if (!startsAction) {
      clause += piece.text;
      continue;
    }
    actions[actions.length - 1].text = clauseEnd(clause);
    actions.push({ verb: piece.text, text: '', look });
    clause = '';
  }
  actions[actions.length - 1].text = clause.trim();
  return actions;
}

function flowDiagramSubStep(
  id: string,
  number: string,
  { text: fullText, goneNames }: MarkedText
): FlowDiagramSubStep {
  const { verb, base, text } = headline(fullText);
  const { kind } = stepLook(verb && base, fullText);
  return { id, number, verb, text, goneNames, kind, subSteps: [] };
}

function flowDiagramStep(
  id: string,
  number: string,
  { text: fullText, goneNames }: MarkedText,
  shownText = fullText
): FlowDiagramStep {
  const actions = flowDiagramActions(shownText, fullText);
  return {
    id,
    number,
    fullText,
    goneNames,
    actions,
    kind: actions[0].look.kind,
    subSteps: [],
    during: [],
  };
}

const ridesArrow = (main: MainStep, index: number, count: number) =>
  !main.split.action &&
  !!main.split.wait &&
  index > 0 &&
  index < count - 1 &&
  !main.step.during.length &&
  !main.step.subSteps.length;

export function flowDiagramModel(
  steps: readonly ProtocolStep[],
  board: SolvedBoard
): FlowDiagramModel {
  const numbers = stepNumbers(steps);
  const numberOf = (id: string) => (numbers.get(id) ?? '').replace('.', '');
  const sections: FlowDiagramSection[] = [];
  const mains: MainStep[] = [];
  let lastOnTrack: MainStep | undefined;
  let lastMain: FlowDiagramStep | undefined;

  for (const group of groupStepsBySection(steps)) {
    const section: FlowDiagramSection = {
      numeral: group.section && numberOf(group.section.id),
      title: group.section?.text.trim() ?? '',
      stepCount: group.stepCount,
      minutes: 0,
      isOvernight: false,
    };
    const sectionIndex = sections.push(section) - 1;
    const hasOwnBox = group.steps.some(step => step.level === 1 && !step.isMeanwhile);
    for (const step of group.steps) {
      const marked = markGoneNames(step.text, board);
      if (step.level > 1) {
        const parent = lastMain?.subSteps[lastMain.subSteps.length - 1];
        const siblings = step.level === 3 && parent ? parent.subSteps : lastMain?.subSteps;
        siblings?.push(flowDiagramSubStep(step.id, numberOf(step.id), marked));
        continue;
      }
      const runsDuring = step.isMeanwhile ? lastOnTrack : undefined;
      if (runsDuring && hasOwnBox) {
        lastMain = flowDiagramStep(step.id, numberOf(step.id), marked);
        runsDuring.step.during.push(lastMain);
        continue;
      }
      const split = splitStepWait(marked.text);
      const main: MainStep = {
        step: flowDiagramStep(step.id, numberOf(step.id), marked, split.action),
        sectionIndex,
        split,
      };
      mains.push(main);
      lastMain = main.step;
      if (runsDuring) continue;
      const times = [split.wait?.time, split.action ? stepTime(split.action) : undefined];
      section.minutes += times.reduce((sum, time) => sum + (time?.minutes ?? 0), 0);
      section.isOvernight ||= times.some(time => time?.isOvernight);
      lastOnTrack = main;
    }
  }

  const canRide = mains.map((main, index) => ridesArrow(main, index, mains.length));
  const sectionsWithBoxes = new Set(
    mains.filter((_, index) => !canRide[index]).map(main => main.sectionIndex)
  );
  const boxes: FlowDiagramBox[] = [];
  const boxed: MainStep[] = [];
  let riding: FlowDiagramWait[] = [];
  mains.forEach((main, index) => {
    const { step, split } = main;
    if (split.wait && canRide[index] && sectionsWithBoxes.has(main.sectionIndex)) {
      riding.push({
        stepId: step.id,
        number: step.number,
        verb: step.actions[0].verb,
        hasOwnBox: false,
        ...split.wait,
      });
      return;
    }
    const previous = boxed[boxed.length - 1];
    if (previous) {
      const own = previous.split;
      const carried =
        own.action && own.wait
          ? [
              {
                stepId: previous.step.id,
                number: previous.step.number,
                verb: undefined,
                hasOwnBox: true,
                ...own.wait,
              },
            ]
          : [];
      boxes[boxes.length - 1].waitsAfter = [...carried, ...riding];
    }
    riding = [];
    boxed.push(main);
    boxes.push({ step, sectionIndex: main.sectionIndex, waitsAfter: [] });
  });

  const last = boxed[boxed.length - 1];
  if (last?.split.action && last.split.wait) {
    last.step.actions = flowDiagramActions(last.step.fullText, last.step.fullText);
  }

  return {
    sections,
    boxes,
    stepOrder: steps.flatMap(step => (step.kind === 'step' && step.level === 1 ? [step.id] : [])),
    minutes: sections.reduce((sum, section) => sum + section.minutes, 0),
    isOvernight: sections.some(section => section.isOvernight),
  };
}

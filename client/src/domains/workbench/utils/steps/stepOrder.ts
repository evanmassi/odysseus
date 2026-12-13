import type { ParsedProtocolStep } from './protocolText';
import type { OutlineStep } from './stepOutline';
import type { ProtocolStep } from '@odysseus/shared-schemas';

type StepLevel = OutlineStep['level'];

export const DEEPEST_STEP_LEVEL: StepLevel = 3;
export const NEW_SECTION_TITLE = 'New section';

const depthOf = (step: ParsedProtocolStep) => (step.kind === 'section' ? 0 : step.level);

export function normalizeStepLevels<Step extends ParsedProtocolStep>(
  steps: readonly Step[]
): Step[] {
  const parentDepths = [0];
  return steps.map(step => {
    const depth = depthOf(step);
    while (parentDepths.length && parentDepths[parentDepths.length - 1] >= depth) {
      parentDepths.pop();
    }
    const level = (parentDepths.push(depth) - 1) as StepLevel;
    return step.kind === 'step' && step.level !== level ? { ...step, level } : step;
  });
}

function subStepsEnd(steps: readonly ProtocolStep[], index: number): number {
  const depth = depthOf(steps[index]);
  let end = index + 1;
  while (end < steps.length && depthOf(steps[end]) > depth) end++;
  return end;
}

const isSameRank = (candidate: ProtocolStep, moving: ProtocolStep) =>
  depthOf(candidate) <= depthOf(moving);

export function moveStepWithSubSteps(
  steps: ProtocolStep[],
  id: string,
  targetId: string,
  isAfter: boolean
): ProtocolStep[] {
  const from = steps.findIndex(step => step.id === id);
  if (from < 0) return steps;
  const end = subStepsEnd(steps, from);
  const moving = steps.slice(from, end);
  if (moving.some(step => step.id === targetId)) return steps;
  const rest = [...steps.slice(0, from), ...steps.slice(end)];
  let to = rest.findIndex(step => step.id === targetId);
  if (to < 0) return steps;
  if (isAfter) {
    to =
      rest[to].kind === 'section' && steps[from].kind !== 'section'
        ? to + 1
        : subStepsEnd(rest, to);
  }
  rest.splice(to, 0, ...moving);
  return normalizeStepLevels(rest);
}

export function moveStepUp(steps: ProtocolStep[], id: string): ProtocolStep[] {
  const index = steps.findIndex(step => step.id === id);
  for (let candidate = index - 1; candidate >= 0; candidate--) {
    if (isSameRank(steps[candidate], steps[index])) {
      return moveStepWithSubSteps(steps, id, steps[candidate].id, false);
    }
  }
  return steps;
}

export function moveStepDown(steps: ProtocolStep[], id: string): ProtocolStep[] {
  const index = steps.findIndex(step => step.id === id);
  if (index < 0) return steps;
  for (let candidate = subStepsEnd(steps, index); candidate < steps.length; candidate++) {
    if (isSameRank(steps[candidate], steps[index])) {
      return moveStepWithSubSteps(steps, id, steps[candidate].id, true);
    }
  }
  return steps;
}

export function removeStep(steps: ProtocolStep[], id: string): ProtocolStep[] {
  const index = steps.findIndex(step => step.id === id);
  if (index < 0) return steps;
  const end = steps[index].kind === 'section' ? index + 1 : subStepsEnd(steps, index);
  return [...steps.slice(0, index), ...steps.slice(end)];
}

function insertBlankStep(
  steps: ProtocolStep[],
  at: number,
  level: StepLevel,
  id: string
): ProtocolStep[] {
  const blank: OutlineStep = { id, kind: 'step', level, text: '', isMeanwhile: false };
  return [...steps.slice(0, at), blank, ...steps.slice(at)];
}

export function insertSubStep(steps: ProtocolStep[], parentId: string, id: string): ProtocolStep[] {
  const index = steps.findIndex(step => step.id === parentId);
  const parent = steps[index];
  if (parent?.kind !== 'step' || parent.level >= DEEPEST_STEP_LEVEL) return steps;
  return insertBlankStep(steps, subStepsEnd(steps, index), (parent.level + 1) as StepLevel, id);
}

export function insertStepBelow(steps: ProtocolStep[], stepId: string, id: string): ProtocolStep[] {
  const index = steps.findIndex(step => step.id === stepId);
  const step = steps[index];
  if (!step) return steps;
  if (step.kind === 'section') return insertBlankStep(steps, index + 1, 1, id);
  return insertBlankStep(steps, subStepsEnd(steps, index), step.level, id);
}

export function insertSection(
  steps: ProtocolStep[],
  stepId: string,
  id: string,
  isBelow: boolean
): ProtocolStep[] {
  const index = steps.findIndex(step => step.id === stepId);
  const step = steps[index];
  if (step?.kind !== 'step' || step.level !== 1) return steps;
  if (!isBelow && steps[index - 1]?.kind === 'section') return steps;
  const at = isBelow ? subStepsEnd(steps, index) : index;
  const section: ProtocolStep = { id, kind: 'section', text: NEW_SECTION_TITLE };
  return [...steps.slice(0, at), section, ...steps.slice(at)];
}

export function levelShifts(
  steps: readonly ProtocolStep[],
  id: string
): { canMoveIn: boolean; canMoveOut: boolean } {
  const index = steps.findIndex(step => step.id === id);
  const step = steps[index];
  if (step?.kind !== 'step') return { canMoveIn: false, canMoveOut: false };
  const withSubSteps = steps.slice(index, subStepsEnd(steps, index));
  const previous = steps[index - 1];
  return {
    canMoveIn:
      previous?.kind === 'step' &&
      previous.level >= step.level &&
      withSubSteps.every(member => depthOf(member) < DEEPEST_STEP_LEVEL),
    canMoveOut: step.level > 1,
  };
}

export function shiftStepLevel(steps: ProtocolStep[], id: string, shift: 1 | -1): ProtocolStep[] {
  const { canMoveIn, canMoveOut } = levelShifts(steps, id);
  if (!(shift > 0 ? canMoveIn : canMoveOut)) return steps;
  const index = steps.findIndex(step => step.id === id);
  const end = subStepsEnd(steps, index);
  return steps.map((step, at) =>
    at >= index && at < end && step.kind === 'step'
      ? { ...step, level: (step.level + shift) as StepLevel }
      : step
  );
}

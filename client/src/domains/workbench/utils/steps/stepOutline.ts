import { bareStepNumber } from './stepNumbering';

import type { ProtocolStep } from '@odysseus/shared-schemas';

export type OutlineStep = Extract<ProtocolStep, { kind: 'step' }>;
export type OutlineSection = Extract<ProtocolStep, { kind: 'section' }>;

interface StepGroup {
  section?: OutlineSection;
  steps: OutlineStep[];
  stepCount: number;
}

export function groupStepsBySection(steps: readonly ProtocolStep[]): StepGroup[] {
  const groups: StepGroup[] = [];
  for (const step of steps) {
    if (step.kind === 'section') {
      groups.push({ section: step, steps: [], stepCount: 0 });
      continue;
    }
    if (!groups.length) groups.push({ steps: [], stepCount: 0 });
    const group = groups[groups.length - 1];
    group.steps.push(step);
    if (step.level === 1) group.stepCount++;
  }
  return groups;
}

export function precedingMainSteps(
  steps: readonly ProtocolStep[],
  numbers: ReadonlyMap<string, string>
): Map<string, string> {
  const preceding = new Map<string, string>();
  let lastMain: string | undefined;
  for (const step of steps) {
    if (step.kind !== 'step' || step.level > 1) continue;
    if (lastMain) preceding.set(step.id, lastMain);
    if (!step.isMeanwhile) lastMain = bareStepNumber(numbers, step.id);
  }
  return preceding;
}

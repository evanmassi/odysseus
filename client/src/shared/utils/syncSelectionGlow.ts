import type { AnimationEvent } from 'react';

const SELECTION_GLOW_PULSE = 'selection-glow-pulse';

export function syncSelectionGlow({
  animationName,
  target,
}: Pick<AnimationEvent, 'animationName' | 'target'>) {
  if (animationName !== SELECTION_GLOW_PULSE || !(target instanceof Element)) return;
  for (const animation of target.getAnimations({ subtree: true })) {
    if (animation instanceof CSSAnimation && animation.animationName === SELECTION_GLOW_PULSE) {
      animation.startTime = 0;
    }
  }
}

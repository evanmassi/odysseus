const TEXT_ENTRY = 'input, textarea, select, [contenteditable="true"]';

export const isTypingIn = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(TEXT_ENTRY) !== null;

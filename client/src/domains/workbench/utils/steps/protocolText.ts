import { withGreekLetters } from '@odysseus/shared-schemas';

import { subStepLabel, subSubStepLabel } from './stepNumbering';
import { normalizeStepLevels } from './stepOrder';

import type { OutlineStep } from './stepOutline';
import type { ProtocolStep } from '@odysseus/shared-schemas';

type WithoutId<Step> = Step extends unknown ? Omit<Step, 'id'> : never;

export type ParsedProtocolStep = WithoutId<ProtocolStep>;

const ROMAN_HEAD = /^([IVX]+)[.)]\s+(.+)$/;
const WORD_HEAD = /^(day|part|section|stage|phase)\s+\d+\b.*$/i;
const NUMBERED = /^(?:step\s*)?\d{1,3}(?:[.)]\s+|\s*:\s*)(.+)$/i;
const LABELED = /^\(?([a-z]+)[.)]\s+(.+)$/;
const BULLET = /^[•·▪●◦*\-–—]\s+(.+)$/;
const NOTE = /^(note|caution|important|tip)\s*[:\-–]\s*(.+)$/i;
const MAX_HEADING_LENGTH = 60;

export const PASTE_EXAMPLE = `PREPARE THE PLATE
1. Dilute the capture antibody to its working concentration in coating
buffer and add 100 µL per well. Seal and incubate overnight at 4°C.
2. Wash the plate three times.
   a. Fill each well with 300 µL of wash buffer and aspirate.
   b. After the last wash, invert the plate and blot it on paper towels.
3. Add 200 µL of blocking buffer per well and incubate for at least
1 h at RT.
Note: blocked plates can be stored sealed at 4°C for up to two weeks.

RUN THE ASSAY
4. Add 100 µL of standards or samples per well. Incubate 2 h at RT.
5. Wash as in step 2.`;

const MOST_LABELS = 100;
const LETTERS_READ_ANYWHERE = 8;
const ROMANS_READ_ANYWHERE = 10;

const labelPositions = (labelAt: (index: number) => string): ReadonlyMap<string, number> =>
  new Map(Array.from({ length: MOST_LABELS }, (_, index) => [labelAt(index), index]));

const LETTERS = labelPositions(subStepLabel);
const ROMANS = labelPositions(subSubStepLabel);

interface LastLabels {
  letter: number;
  roman: number;
}

const NO_LABELS: LastLabels = { letter: -1, roman: -1 };

function labelAfter(lines: readonly string[], index: number): string | undefined {
  for (const line of lines.slice(index + 1)) {
    if (NUMBERED.test(line)) return undefined;
    const label = LABELED.exec(line)?.[1];
    if (label !== undefined && (LETTERS.has(label) || ROMANS.has(label))) return label;
  }
  return undefined;
}

function labelKind(
  label: string,
  next: string | undefined,
  last: LastLabels
): keyof LastLabels | undefined {
  const letter = LETTERS.get(label) ?? NaN;
  const roman = ROMANS.get(label) ?? NaN;
  if (next !== undefined && LETTERS.get(next) === letter + 1) return 'letter';
  if (next !== undefined && ROMANS.get(next) === roman + 1) return 'roman';
  const isNextLetter = letter === last.letter + 1;
  const isNextRoman = roman === last.roman + 1;
  if (isNextLetter && isNextRoman) return last.roman < 0 ? 'letter' : 'roman';
  if (isNextLetter) return 'letter';
  if (isNextRoman || roman < ROMANS_READ_ANYWHERE) return 'roman';
  return letter < LETTERS_READ_ANYWHERE ? 'letter' : undefined;
}

const step = (level: OutlineStep['level'], text: string): ParsedProtocolStep => ({
  kind: 'step',
  level,
  text,
  isMeanwhile: false,
});

const capitalized = (word: string) => `${word[0].toUpperCase()}${word.slice(1).toLowerCase()}`;

export function parseProtocolText(raw: string): ParsedProtocolStep[] {
  const lines = raw
    .replace(/\r/g, '')
    .replace(/(\w)-\n(\w)/g, '$1$2')
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim());
  const isNumbered = lines.some(line => NUMBERED.test(line));
  const parsed: ParsedProtocolStep[] = [];
  let isAfterGap = false;
  let bulletLevel: 0 | 1 | 2 = 0;
  let last = NO_LABELS;

  for (const [index, line] of lines.entries()) {
    if (!line) {
      isAfterGap = true;
      continue;
    }
    const current = parsed[parsed.length - 1];
    const openStep = current?.kind === 'step' ? current : undefined;
    const isHeadingShaped = line.length <= MAX_HEADING_LENGTH && !/[.!?]$/.test(line);
    const isShouting = /[A-Z]{3}/.test(line) && line === line.toUpperCase();
    const [, label, labeledText] = LABELED.exec(line) ?? [];
    const kind = label && labelKind(label, labelAfter(lines, index), last);
    let match: RegExpExecArray | null;
    if ((match = ROMAN_HEAD.exec(line))) {
      parsed.push({ kind: 'section', text: match[2] });
    } else if (WORD_HEAD.test(line) && isHeadingShaped) {
      parsed.push({ kind: 'section', text: line.replace(/:$/, '') });
    } else if (isHeadingShaped && (/:$/.test(line) || isShouting) && !NUMBERED.test(line)) {
      parsed.push({ kind: 'section', text: line.replace(/:$/, '') });
    } else if ((match = NUMBERED.exec(line))) {
      parsed.push(step(1, match[1]));
    } else if (kind === 'letter') {
      parsed.push(step(2, labeledText));
      last = { letter: LETTERS.get(label) ?? -1, roman: -1 };
    } else if (kind === 'roman') {
      parsed.push(step(last.letter < 0 ? 2 : 3, labeledText));
      last = { ...last, roman: ROMANS.get(label) ?? -1 };
    } else if ((match = BULLET.exec(line))) {
      bulletLevel = bulletLevel || (openStep ? 2 : 1);
      parsed.push(step(bulletLevel, match[1]));
      isAfterGap = false;
      continue;
    } else if ((match = NOTE.exec(line)) && openStep) {
      openStep.text += ` ${capitalized(match[1])}: ${match[2]}`;
    } else if (openStep && (isNumbered || (!isAfterGap && !bulletLevel))) {
      openStep.text += ` ${line}`;
    } else {
      parsed.push(step(1, line));
    }
    isAfterGap = false;
    bulletLevel = 0;
    const added = parsed[parsed.length - 1];
    if (added.kind === 'section' || added.level === 1) last = NO_LABELS;
  }
  return normalizeStepLevels(
    parsed.map(item => ({ ...item, text: withGreekLetters(item.text.trim()) }))
  );
}

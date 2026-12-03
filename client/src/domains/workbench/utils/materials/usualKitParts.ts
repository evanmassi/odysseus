import { kitSubject, knownKitParts } from './kitContents';
import { guessMaterial, type MaterialKnowledge } from './materialGuesser';
import { materialFromGuess } from './materialItems';
import { kitMemoryKey } from './materialKits';

import type { LabMemory, MaterialItem } from '@odysseus/shared-schemas';

const SOURCE_FIELD = 'source';
const ANALYTES_FIELD = 'analytes';
const TARGET_FIELD = 'target';

export function defaultPartsOf(kit: MaterialItem, memory: LabMemory): MaterialItem[] {
  const source = kit.values[SOURCE_FIELD]?.trim();
  const analytes = kit.values[ANALYTES_FIELD]?.trim();
  return knownKitParts(kit.name).map(({ isForAnalytes, ...template }) =>
    materialFromGuess(
      {
        ...template,
        values: {
          ...template.values,
          ...(source && { [SOURCE_FIELD]: source }),
          ...(isForAnalytes && analytes && { [TARGET_FIELD]: analytes }),
        },
        why: `a default part of ${kit.name}`,
        source: 'list',
      },
      memory
    )
  );
}

export function usualPartsOf(
  kit: MaterialItem,
  memory: LabMemory,
  known: MaterialKnowledge
): MaterialItem[] {
  const remembered = memory.kitParts[kitMemoryKey(kit)];
  return remembered?.length
    ? remembered.map(name => materialFromGuess({ ...guessMaterial(name, known), name }, memory))
    : defaultPartsOf(kit, memory);
}

const spokenName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

const isCopyOf = (partName: string, defaultName: string) =>
  partName === defaultName ||
  partName.endsWith(` ${defaultName}`) ||
  partName.startsWith(`${defaultName} `);

export function missingDefaultParts(kit: MaterialItem, parts: readonly MaterialItem[]): string[] {
  const partNames = parts.map(part => spokenName(part.name));
  return knownKitParts(kit.name)
    .map(template => template.name)
    .filter(name => !partNames.some(partName => isCopyOf(partName, spokenName(name))));
}

export const kitPartLabel = (kit: MaterialItem): string => kitSubject(kit.name) || kit.name.trim();

const capitalized = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const startsWithPrefix = (name: string, prefix: string) =>
  !!prefix && name.toLowerCase().startsWith(prefix.toLowerCase());

export function kitPartPrefix(partName: string, kitLabel: string): string {
  const prefix = `${kitLabel} `;
  return kitLabel && startsWithPrefix(partName, prefix) && partName.slice(prefix.length).trim()
    ? partName.slice(0, prefix.length)
    : '';
}

export const nameUnderKit = (partName: string, prefix: string): string =>
  startsWithPrefix(partName, prefix) ? capitalized(partName.slice(prefix.length)) : partName;

export function nameOverKit(shownName: string, partName: string, prefix: string): string {
  if (!prefix || !shownName || startsWithPrefix(shownName, prefix)) return shownName;
  const bare = startsWithPrefix(partName, prefix) ? partName.slice(prefix.length) : '';
  const keepsLowerStart = !!bare && shownName.charAt(0) === capitalized(bare).charAt(0);
  return `${prefix}${keepsLowerStart ? bare.charAt(0) : shownName.charAt(0)}${shownName.slice(1)}`;
}

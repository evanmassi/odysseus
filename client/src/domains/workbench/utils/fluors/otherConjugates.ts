import { normalizeMaterialKey } from '@odysseus/shared-schemas';

type OtherConjugate = readonly [name: string, ...spellings: string[]];

export const OTHER_CONJUGATES: readonly OtherConjugate[] = [
  ['HRP', 'horseradish peroxidase', 'Peroxidase'],
  ['Biotin', 'biotinylated'],
  ['AP', 'alkaline phosphatase'],
  ['Digoxigenin', 'DIG'],
  ['SULFO-TAG'],
];

const nameByKey: ReadonlyMap<string, string> = new Map(
  OTHER_CONJUGATES.flatMap(spellings =>
    spellings.map(spelling => [normalizeMaterialKey(spelling), spellings[0]] as const)
  )
);

export const findOtherConjugate = (spelling: string): string | undefined =>
  nameByKey.get(normalizeMaterialKey(spelling));

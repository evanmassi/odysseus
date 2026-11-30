import { z } from 'zod';

export const REFERENCE_LISTS = ['cellosaurus', 'chebi', 'hgnc', 'mgi'] as const;

const MOST_LOOKUP_KEYS = 50;
const LONGEST_LOOKUP_KEY = 200;

export const referenceLookupRequestSchema = z.object({
  keys: z.array(z.string().min(1).max(LONGEST_LOOKUP_KEY)).min(1).max(MOST_LOOKUP_KEYS),
});

const referenceMatchSchema = z.object({
  key: z.string(),
  list: z.enum(REFERENCE_LISTS),
  id: z.string(),
  name: z.string(),
  facts: z.record(z.string(), z.string()),
});

export const referenceLookupResponseSchema = z.object({
  matches: z.array(referenceMatchSchema),
});

export type ReferenceList = (typeof REFERENCE_LISTS)[number];
export type ReferenceMatch = z.infer<typeof referenceMatchSchema>;

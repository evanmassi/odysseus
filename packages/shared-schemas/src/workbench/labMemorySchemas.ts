import { z } from 'zod';

import { fieldDefinitionSchema, protocolFluorSchema } from './protocolFileSchemas';

export const LAB_MEMORY_FILE_FORMAT = 'odysseus-workbench-lab-memory';
export const LAB_MEMORY_VERSION = 4;

const textMap = z.record(z.string(), z.string());
const keyList = z.array(z.string());

const rememberedMaterialSchema = z.object({
  group: z.string(),
  type: z.string(),
  values: textMap,
  units: textMap,
  customFields: z.array(fieldDefinitionSchema),
  shownFields: keyList,
});

const rememberedLotSchema = z.object({
  values: textMap,
  units: textMap,
});

const knownDonorSchema = z.object({
  name: z.string(),
  material: z.string(),
  values: textMap,
  units: textMap,
});

const labMemorySchema = z.object({
  knownTypes: z.record(z.string(), z.object({ group: z.string(), type: z.string() })),
  materials: z.record(z.string(), rememberedMaterialSchema),
  lots: z.record(z.string(), z.array(rememberedLotSchema)),
  fields: z.record(z.string(), z.array(fieldDefinitionSchema)),
  startingFields: z.record(z.string(), keyList),
  fluors: z.record(z.string(), protocolFluorSchema),
  donors: z.record(z.string(), knownDonorSchema),
  donorFields: z.array(fieldDefinitionSchema),
  startingDonorFields: z.record(z.string(), keyList),
  names: textMap,
  kitParts: z.record(z.string(), keyList),
});

export const labMemoryFileSchema = z.object({
  format: z.literal(LAB_MEMORY_FILE_FORMAT),
  version: z.literal(LAB_MEMORY_VERSION),
  savedAt: z.string(),
  memory: labMemorySchema,
});

export type RememberedMaterial = z.infer<typeof rememberedMaterialSchema>;
export type RememberedLot = z.infer<typeof rememberedLotSchema>;
export type KnownDonor = z.infer<typeof knownDonorSchema>;
export type LabMemory = z.infer<typeof labMemorySchema>;
export type LabMemoryFile = z.infer<typeof labMemoryFileSchema>;

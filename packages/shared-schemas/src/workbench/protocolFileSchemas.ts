import { z } from 'zod';

export const PROTOCOL_FILE_FORMAT = 'odysseus-workbench-protocol';
export const PROTOCOL_FILE_VERSION = 24;

const id = z.string().min(1);
const textMap = z.record(z.string(), z.string());

const FIELD_KINDS = ['text', 'number', 'date', 'choice'] as const;
const FIELD_SCOPES = ['material', 'instance', 'run'] as const;

export const fieldDefinitionSchema = z.object({
  key: z.string(),
  label: z.string(),
  kind: z.enum(FIELD_KINDS),
  scope: z.enum(FIELD_SCOPES),
  unit: z.string(),
  options: z.array(z.string()),
  defaultUnit: z.string().optional(),
  units: z.array(z.string()).optional(),
  nameByUnit: textMap.optional(),
  warnsWhenPast: z.boolean().optional(),
});

const stepSchema = z.discriminatedUnion('kind', [
  z.object({
    id,
    kind: z.literal('step'),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    text: z.string(),
    isMeanwhile: z.boolean(),
  }),
  z.object({ id, kind: z.literal('section'), text: z.string() }),
]);

const pageSchema = z.object({
  id,
  name: z.string(),
  steps: z.array(stepSchema),
});

const cardFrame = {
  id,
  page: id,
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
  isCollapsed: z.boolean(),
};

const cardBase = { ...cardFrame, title: z.string() };

const materialInstancesSchema = z.object({
  label: z.string(),
  shownFields: z.array(z.string()),
  customFields: z.array(fieldDefinitionSchema),
  rows: z.array(z.object({ id, name: z.string(), values: textMap, units: textMap })),
});

const materialItemSchema = z.object({
  id,
  group: z.string(),
  type: z.string(),
  name: z.string(),
  shownFields: z.array(z.string()),
  values: textMap,
  units: textMap,
  customFields: z.array(fieldDefinitionSchema),
  fieldLabels: textMap,
  isSetAside: z.boolean(),
  recipe: z.array(z.object({ id, materialId: z.string(), amount: z.string(), unit: z.string() })),
  instances: materialInstancesSchema.optional(),
  kitId: z.string().optional(),
});

const protocolMaterialsSchema = z.object({
  items: z.array(materialItemSchema),
  customGroups: z.array(z.string()),
});

const materialsCardSchema = z.object({
  ...cardBase,
  type: z.literal('materials'),
  foldedGroups: z.array(z.string()),
  isSetAsideOpen: z.boolean(),
});

const savedTermSchema = z.object({
  key: z.string(),
  noun: z.string().optional(),
  of: z.string().optional(),
});

const valueItemSchema = z.union([
  z.object({ id, row: z.string(), materialField: z.string() }),
  z.object({
    id,
    name: z.string(),
    value: z.string(),
    unit: z.string(),
    row: z.string().optional(),
    term: savedTermSchema.optional(),
  }),
]);

const valueRowSchema = z.union([
  z.object({ id, materialId: z.string(), materialName: z.string().optional() }),
  z.object({ id, mixName: z.string() }),
]);

const protocolValuesSchema = z.object({
  items: z.array(valueItemSchema),
  rows: z.array(valueRowSchema),
  assaySetupTitle: z.string().optional(),
});

const protocolCalculationsSchema = z.object({
  items: z.array(
    z.object({
      id,
      name: z.string(),
      materialId: z.string().optional(),
      materialName: z.string().optional(),
      formula: z.string(),
      unit: z.string(),
      term: savedTermSchema.optional(),
    })
  ),
});

const SERIES_DIRECTIONS = ['right', 'down', 'left', 'up'] as const;

const seriesPrepSchema = z.object({
  roundTo: z.string().optional(),
  diluent: z.string().optional(),
});

const seriesSchema = z.union([
  z.object({
    typedValues: z.array(z.string()),
    prep: seriesPrepSchema.optional(),
  }),
  z.object({
    top: z.string(),
    unit: z.string(),
    dilutionFactor: z.string(),
    prep: seriesPrepSchema.optional(),
    points: z.string().optional(),
    replicates: z.string().optional(),
    materialId: z.string().optional(),
    togetherWith: z.string().optional(),
  }),
]);

const sampleEntrySchema = z.object({
  valueId: z.string().optional(),
  amount: z.string().optional(),
  unit: z.string().optional(),
  seriesId: z.string().optional(),
  seriesPoint: z.number().int().min(0).optional(),
});

const LINE_ROLES = ['auto', 'fill', 'band', 'stripe', 'tag', 'caption', 'hover'] as const;
const LINE_MARKS = ['outline', 'bracket'] as const;

const materialLinkSchema = z.object({
  materialId: id,
  instanceId: id.optional(),
  name: z.string(),
  shortName: z.string().optional(),
});

const plateLineSchema = z.object({
  id,
  name: z.string(),
  links: z.array(materialLinkSchema).optional(),
  values: z.array(
    z.object({
      id,
      text: z.string(),
      color: z.string().optional(),
      links: z.array(materialLinkSchema).optional(),
    })
  ),
  role: z.enum(LINE_ROLES),
  hiddenIndicators: z.array(z.enum(LINE_MARKS)).optional(),
  ratioTo: z.string().optional(),
});

export const PLATE_FORMATS = ['6', '12', '24', '48', '96', '384'] as const;
export type PlateFormat = (typeof PLATE_FORMATS)[number];
const OTHER_LABWARE_FORMATS = [
  'T25',
  'T75',
  'T175',
  'dish10',
  'tube1.5',
  'facs',
  'tube15',
  'tube50',
] as const;

const PLATE_MAP_SIDES = ['assay', 'stain'] as const;

const plateMapSchema = z.object({
  id,
  title: z.string(),
  plates: z.array(z.object({ id, labware: z.enum(PLATE_FORMATS), name: z.string() })),
  otherLabware: z.array(
    z.object({ id, labware: z.enum(OTHER_LABWARE_FORMATS), count: z.number().int().min(1) })
  ),
  lines: z.array(plateLineSchema),
  samples: z.record(z.string(), z.record(z.string(), sampleEntrySchema)),
  seriesDirections: z.record(z.string(), z.enum(SERIES_DIRECTIONS)),
  otherLabwareTabName: z.string().optional(),
  stain: textMap,
  stainedIn: textMap,
  control: textMap,
});

const controlSchema = z.object({ id, name: z.string(), color: z.string() });

const plateMapCardSchema = z.object({
  ...cardFrame,
  type: z.literal('plateMap'),
  shows: id,
  side: z.enum(PLATE_MAP_SIDES),
  activeTabId: z.string(),
  showsReplicatesAsOne: z.boolean(),
});

const INSTRUMENT_KINDS = ['conventional', 'spectral'] as const;

const cytometerSchema = z.object({
  name: z.string(),
  kind: z.enum(INSTRUMENT_KINDS),
  lasers: z
    .array(
      z.object({
        name: z.string(),
        nm: z.number().positive(),
        detectors: z.array(z.object({ id, filter: z.string(), usual: z.string() })),
      })
    )
    .min(1),
});

const flowCytometryPanelSchema = z.object({
  id,
  title: z.string(),
  cytometer: cytometerSchema.optional(),
  markers: z.array(
    z.object({
      id,
      materialId: z.string(),
      detectorId: z.string(),
      staining: z.string(),
      secondary: z.object({ materialId: z.string(), staining: z.string() }).optional(),
    })
  ),
  stains: z.array(
    z.object({
      id,
      name: z.string(),
      color: z.string().optional(),
      markerIds: z.array(z.string()),
      plus: z.array(
        z.object({
          id,
          materialId: z.string(),
          staining: z.string(),
          amount: z.string().optional(),
          unit: z.string().optional(),
        })
      ),
      buffers: z.record(z.string(), z.string()).optional(),
    })
  ),
  buffer: z.string().optional(),
});

const flowCytometryPanelCardSchema = z.object({
  ...cardFrame,
  type: z.literal('flowCytometryPanel'),
  shows: id,
});

const noteRunSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('text'),
    text: z.string().min(1),
    isBold: z.boolean().optional(),
    isItalic: z.boolean().optional(),
  }),
  z.object({ kind: z.literal('reference'), name: z.string().min(1), id: z.string().optional() }),
]);

const NOTE_PART_KINDS = ['paragraph', 'heading', 'bullet', 'numbered'] as const;

const notePartSchema = z.object({
  kind: z.enum(NOTE_PART_KINDS),
  runs: z.array(noteRunSchema),
  level: z.union([z.literal(2), z.literal(3)]).optional(),
});

const noteSchema = z.object({
  id,
  title: z.string(),
  body: z.array(notePartSchema),
});

const noteCardSchema = z.object({
  ...cardFrame,
  type: z.literal('note'),
  shows: id,
});

export const protocolFluorSchema = z.object({
  name: z.string().min(1),
  lasers: z.array(z.number().positive()).min(1),
  peak: z.number().positive(),
});

const protocolCardSchema = z.discriminatedUnion('type', [
  materialsCardSchema,
  z.object({ ...cardBase, type: z.literal('values') }),
  z.object({ ...cardBase, type: z.literal('calculations') }),
  plateMapCardSchema,
  flowCytometryPanelCardSchema,
  noteCardSchema,
  z.object({ ...cardBase, type: z.literal('procedure') }),
  z.object({ ...cardBase, type: z.literal('dilutions') }),
  z.object({ ...cardBase, type: z.literal('flowDiagram') }),
]);

const protocolSchema = z.object({
  title: z.string(),
  descriptor: z.string(),
  purpose: z.string(),
  runNumber: z.string(),
  runOn: z.object({ from: z.string(), to: z.string() }),
  pages: z.array(pageSchema).min(1),
  materials: protocolMaterialsSchema,
  values: protocolValuesSchema,
  calculations: protocolCalculationsSchema,
  series: z.record(z.string(), seriesSchema),
  plateMaps: z.array(plateMapSchema),
  controls: z.array(controlSchema),
  flowCytometryPanels: z.array(flowCytometryPanelSchema),
  notes: z.array(noteSchema),
  cards: z.array(protocolCardSchema),
  keptBoth: z.array(z.string()),
  ignoredSuggestions: z.array(z.string()),
  fluors: z.array(protocolFluorSchema),
  diluent: z.string(),
});

export const protocolFileSchema = z.object({
  format: z.literal(PROTOCOL_FILE_FORMAT),
  version: z.literal(PROTOCOL_FILE_VERSION),
  savedAt: z.string(),
  protocol: protocolSchema,
});

export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;
export type ProtocolStep = z.infer<typeof stepSchema>;
export type ProtocolPage = z.infer<typeof pageSchema>;
export type ProtocolCard = z.infer<typeof protocolCardSchema>;
export type ProtocolCardType = ProtocolCard['type'];
export type MaterialItem = z.infer<typeof materialItemSchema>;
export type MaterialInstances = z.infer<typeof materialInstancesSchema>;
export type MaterialInstance = MaterialInstances['rows'][number];
export type MaterialsCard = z.infer<typeof materialsCardSchema>;
export type ProtocolValues = z.infer<typeof protocolValuesSchema>;
export type ValueItem = ProtocolValues['items'][number];
export type ValueRow = ProtocolValues['rows'][number];
export type ProtocolCalculations = z.infer<typeof protocolCalculationsSchema>;
export type CalculationItem = ProtocolCalculations['items'][number];
export type PlateMap = z.infer<typeof plateMapSchema>;
export type PlateMapCard = z.infer<typeof plateMapCardSchema>;
export type ProtocolControl = z.infer<typeof controlSchema>;
export type FlowCytometryPanel = z.infer<typeof flowCytometryPanelSchema>;
export type FlowCytometryPanelCard = z.infer<typeof flowCytometryPanelCardSchema>;
export type ProtocolNote = z.infer<typeof noteSchema>;
export type NotePart = z.infer<typeof notePartSchema>;
export type NoteRun = z.infer<typeof noteRunSchema>;
export type NoteCard = z.infer<typeof noteCardSchema>;
export type Stain = FlowCytometryPanel['stains'][number];
export type Cytometer = z.infer<typeof cytometerSchema>;
export type ProtocolFluor = z.infer<typeof protocolFluorSchema>;
export type PlateLine = z.infer<typeof plateLineSchema>;
export type LineValue = PlateLine['values'][number];
export type MaterialLink = z.infer<typeof materialLinkSchema>;
export type SavedTerm = z.infer<typeof savedTermSchema>;
export type ProtocolSeries = z.infer<typeof seriesSchema>;
export type SampleEntry = z.infer<typeof sampleEntrySchema>;
export type Protocol = z.infer<typeof protocolSchema>;
export type ProtocolFile = z.infer<typeof protocolFileSchema>;

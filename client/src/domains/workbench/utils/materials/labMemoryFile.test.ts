import { LAB_MEMORY_VERSION, normalizeMaterialKey } from '@odysseus/shared-schemas';

import { WorkbenchFileError } from '../protocolFile/workbenchFile';

import { EMPTY_LAB_MEMORY, rememberKind, rememberName, withLoadedMemory } from './labMemory';
import { labMemoryFileName, readLabMemoryFile, writeLabMemoryFile } from './labMemoryFile';
import { LOT_FIELD } from './materialCatalog';

import type { FieldDefinition, LabMemory } from '@odysseus/shared-schemas';

const instanceField = (key: string, label: string): FieldDefinition => ({
  key,
  label,
  kind: 'text',
  scope: 'instance',
  unit: '',
  options: [],
});

const learned: LabMemory = rememberName(
  rememberKind(EMPTY_LAB_MEMORY, 'Compound X', 'chem', 'Drug or inhibitor'),
  'cpd x',
  'Compound X'
);

describe('lab memory file', () => {
  it('loads back exactly what was saved', () => {
    expect(readLabMemoryFile(writeLabMemoryFile(learned))).toEqual(learned);
  });

  it('loads a file saved before control names were remembered, with none remembered', () => {
    const saved = JSON.parse(writeLabMemoryFile(learned));
    delete saved.memory.controlNames;
    expect(readLabMemoryFile(JSON.stringify(saved))).toEqual(learned);
  });

  it('turns away a protocol or anything else', () => {
    expect(() => readLabMemoryFile('{"format":"odysseus-workbench-protocol"}')).toThrow(
      new WorkbenchFileError("This isn't a workbench lab memory file.")
    );
    expect(() => readLabMemoryFile('{nope')).toThrow(WorkbenchFileError);
  });

  it('turns away a file saved by a different version', () => {
    const older = { ...JSON.parse(writeLabMemoryFile(learned)), version: LAB_MEMORY_VERSION - 1 };
    expect(() => readLabMemoryFile(JSON.stringify(older))).toThrow(
      "This lab memory was saved by a different version of the workbench and can't be opened."
    );
  });

  it('says where a file is damaged', () => {
    const damaged = JSON.parse(writeLabMemoryFile(learned));
    damaged.memory.names = ['not', 'a', 'record'];
    expect(() => readLabMemoryFile(JSON.stringify(damaged))).toThrow(/damaged at memory\.names/);
  });

  it('names the file after the day it was saved', () => {
    expect(labMemoryFileName(new Date(2026, 10, 30, 23, 30))).toBe('lab-memory-2026-11-30.json');
  });
});

describe('withLoadedMemory', () => {
  it('adds what the file knows, keeps the rest, and lets the file win where both know a name', () => {
    const here = rememberKind(
      rememberKind(EMPTY_LAB_MEMORY, 'Compound X', 'chem', 'Chemical'),
      'Only here',
      'media',
      'Buffer'
    );
    const merged = withLoadedMemory(here, learned);
    expect(merged.knownTypes[normalizeMaterialKey('Compound X')]).toEqual({
      group: 'chem',
      type: 'Drug or inhibitor',
    });
    expect(merged.knownTypes[normalizeMaterialKey('Only here')]).toEqual({
      group: 'media',
      type: 'Buffer',
    });
    expect(merged.names).toEqual(learned.names);
  });

  it('keeps one donor field per key for each type, the file’s wording winning', () => {
    const donors = 'bio|Primary cells';
    const here = {
      ...EMPTY_LAB_MEMORY,
      instanceFields: {
        [donors]: [instanceField('age', 'Age'), instanceField('hla', 'HLA')],
        'bio|Cell line': [instanceField('stock', 'Stock box')],
      },
    };
    const loaded = {
      ...EMPTY_LAB_MEMORY,
      instanceFields: { [donors]: [instanceField('age', 'Age (years)')] },
    };
    const merged = withLoadedMemory(here, loaded).instanceFields;
    expect(merged[donors].map(field => field.label)).toEqual(['HLA', 'Age (years)']);
    expect(merged['bio|Cell line'].map(field => field.label)).toEqual(['Stock box']);
  });

  it('keeps this computer’s lots and fields where the file knows others for the same material or type', () => {
    const pbmc = normalizeMaterialKey('PBMC');
    const drugs = 'chem|Drug or inhibitor';
    const lotOf = (lot: string, expires: string) => ({
      name: lot,
      values: { [LOT_FIELD]: lot, expires },
      units: {},
    });
    const here = {
      ...EMPTY_LAB_MEMORY,
      instances: { [pbmc]: [lotOf('L1', '2026'), lotOf('L3', '2026')] },
      fields: { [drugs]: [instanceField('target', 'Target'), instanceField('vendor', 'Vendor')] },
    };
    const loaded = {
      ...EMPTY_LAB_MEMORY,
      instances: { [pbmc]: [lotOf('L2', '2027'), lotOf('L3', '2027')] },
      fields: { [drugs]: [instanceField('vendor', 'Supplier'), instanceField('cas', 'CAS')] },
    };
    const merged = withLoadedMemory(here, loaded);
    expect(merged.instances[pbmc]).toEqual([
      lotOf('L1', '2026'),
      lotOf('L3', '2027'),
      lotOf('L2', '2027'),
    ]);
    expect(merged.fields[drugs].map(field => field.label)).toEqual(['Target', 'Supplier', 'CAS']);
  });
});

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = join(root, 'client/src/domains/workbench/assets/reference-lists');
const versionsFile = join(root, 'packages/shared-schemas/src/workbench/referenceListVersions.ts');

const CELLOSAURUS = 'https://ftp.expasy.org/databases/cellosaurus/cellosaurus.txt';
const CHEBI = 'https://ftp.ebi.ac.uk/pub/databases/chebi/flat_files';
const HGNC =
  'https://storage.googleapis.com/public-download-files/hgnc/tsv/tsv/hgnc_complete_set.txt';
const MGI = 'https://www.informatics.jax.org/downloads/reports/MRK_List2.rpt';

const CURATED_STARS = '3';
const CHEBI_NAME_TYPES = new Set(['SYNONYM', 'INN', 'BRAND NAME']);
const ENGLISH = 'en';
const HGNC_PROTEIN_CODING = 'protein-coding gene';
const MGI_PROTEIN_CODING = 'protein coding gene';
const LONGEST_TYPED_NAME = 60;
const APP_SEX = { Female: 'Female', Male: 'Male', 'Mixed sex': 'Mixed' };
const DERIVED_FROM = 'Derived from site: ';
const CAS_ACCESSION = 'CAS';
const CAS_NUMBER = /^\d{2,7}-\d{2}-\d$/;

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  return (url.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8');
}

const clean = text => text.replace(/[\t\r\n]+/g, ' ').trim();

const unique = (values, except) =>
  [...new Set(values.map(clean).filter(value => value && value !== except))].sort();

const typedNames = (values, except) =>
  unique(values, except).filter(value => value.length <= LONGEST_TYPED_NAME);

function tsvRows(text) {
  const [header, ...lines] = text.split('\n').filter(line => line.trim());
  const columns = header.split('\t');
  return lines.map(line => {
    const cells = line.split('\t');
    return Object.fromEntries(columns.map((column, at) => [column, cells[at] ?? '']));
  });
}

const pipeList = cell => cell.replace(/^"|"$/g, '').split('|');

function commonSpeciesName(line) {
  const species = line.split('! ')[1] ?? '';
  return /\(([^)]+)\)$/.exec(species)?.[1] ?? species;
}

function cellosaurusEntries(text) {
  const entries = [];
  for (const record of text.split('\n//')) {
    const lines = record.split('\n').filter(line => /^[A-Z]{2} {3}/.test(line));
    const field = code =>
      lines.filter(line => line.startsWith(`${code}   `)).map(line => line.slice(5));
    const [name] = field('ID');
    const [accession] = field('AC');
    if (!name || !accession) continue;
    entries.push({
      id: accession,
      name,
      synonyms: typedNames(
        field('SY').flatMap(line => line.split('; ')),
        name
      ),
      species: unique(field('OX').map(commonSpeciesName)),
      sex: APP_SEX[field('SX')[0]] ?? '',
      diseases: unique(field('DI').map(line => line.split('; ').slice(2).join('; '))),
      tissue: unique(
        field('CC')
          .filter(line => line.startsWith(DERIVED_FROM))
          .map(line => (line.slice(DERIVED_FROM.length).split('; ')[1] ?? '').replace(/\.$/, ''))
      ),
    });
  }
  return entries;
}

function chebiEntries(compounds, names, chemicalData, accessions) {
  const curated = new Map(
    tsvRows(compounds)
      .filter(row => row.stars === CURATED_STARS)
      .map(row => [row.id, { accession: row.chebi_accession, name: clean(row.ascii_name) }])
  );
  const synonyms = new Map();
  for (const row of tsvRows(names)) {
    if (!curated.has(row.compound_id) || row.language_code !== ENGLISH) continue;
    if (!CHEBI_NAME_TYPES.has(row.type)) continue;
    synonyms.set(row.compound_id, [...(synonyms.get(row.compound_id) ?? []), row.ascii_name]);
  }
  const chemistry = new Map();
  for (const row of tsvRows(chemicalData)) {
    if (curated.has(row.compound_id) && !chemistry.has(row.compound_id) && row.mass) {
      chemistry.set(row.compound_id, { mass: row.mass, formula: row.formula });
    }
  }
  const casNumbers = new Map();
  for (const row of tsvRows(accessions)) {
    if (!curated.has(row.compound_id) || row.type !== CAS_ACCESSION) continue;
    if (!CAS_NUMBER.test(row.accession_number)) continue;
    casNumbers.set(row.compound_id, [
      ...(casNumbers.get(row.compound_id) ?? []),
      row.accession_number,
    ]);
  }
  return [...curated].map(([compoundId, { accession, name }]) => ({
    id: accession,
    name,
    synonyms: typedNames(synonyms.get(compoundId) ?? [], name),
    mass: chemistry.get(compoundId)?.mass ?? '',
    formula: clean(chemistry.get(compoundId)?.formula ?? ''),
    cas: unique(casNumbers.get(compoundId) ?? [])[0] ?? '',
  }));
}

const hgncEntries = text =>
  tsvRows(text)
    .filter(row => row.locus_group === HGNC_PROTEIN_CODING)
    .map(row => ({
      id: row.hgnc_id,
      name: row.symbol,
      synonyms: typedNames(
        [row.name, ...pipeList(row.alias_symbol), ...pipeList(row.prev_symbol)],
        row.symbol
      ),
    }));

const mgiEntries = text =>
  tsvRows(text)
    .filter(row => row['Feature Type'] === MGI_PROTEIN_CODING)
    .map(row => ({
      id: row['MGI Accession ID'],
      name: row['Marker Symbol'],
      synonyms: typedNames(
        [row['Marker Name'], ...pipeList(row['Marker Synonyms (pipe-separated)'])],
        row['Marker Symbol']
      ),
    }));

function writeList(file, entries) {
  const facts = Object.keys(entries[0]).filter(key => !['id', 'name', 'synonyms'].includes(key));
  const cell = value =>
    Array.isArray(value)
      ? value.map(item => item.replaceAll('|', '/')).join('|')
      : clean(String(value));
  const lines = [...entries]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(entry => ['id', 'name', 'synonyms', ...facts].map(key => cell(entry[key])).join('\t'));
  const tsv = [['id', 'name', 'synonyms', ...facts].join('\t'), ...lines, ''].join('\n');
  writeFileSync(join(outputDir, file), gzipSync(tsv, { level: 9 }));
  return entries.length;
}

const versionIn = (text, pattern) => pattern.exec(text)?.[1] ?? '';

const credits = ({ cellosaurus, chebi, hgnc, mgi }) => `# Reference lists

The workbench recognizes material names with these public lists. The files here are trimmed
copies made by \`scripts/trim-reference-lists.mjs\`: each keeps only names, synonyms of up to
${LONGEST_TYPED_NAME} characters and the facts the workbench fills in. ChEBI is cut to its
three-star (curated) entries, and HGNC and MGI to protein-coding genes.

| List | Entries | Version | License |
| ---- | ------- | ------- | ------- |
| [Cellosaurus](https://www.cellosaurus.org) | ${cellosaurus.entries} | ${cellosaurus.version} | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [ChEBI](https://www.ebi.ac.uk/chebi) | ${chebi.entries} | ${chebi.version} | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [HGNC](https://www.genenames.org) | ${hgnc.entries} | | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [MGI](https://www.informatics.jax.org) | ${mgi.entries} | | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

ChEBI data is from http://www.ebi.ac.uk/chebi - the version of ChEBI is ${chebi.version}.

## Citations

- Bairoch A. The Cellosaurus, a cell line knowledge resource. J. Biomol. Tech. 29:25-38 (2018).
  doi:10.7171/jbt.18-2902-002
- Malik A, et al. ChEBI: re-engineered for a sustainable future. Nucleic Acids Res. (2025).
  doi:10.1093/nar/gkaf1271
- Genenames.org: the HGNC and PGNC resources in 2026. Nucleic Acids Res. 54(D1) (2026).
- Baldarelli RM, Smith CL, Ringwald M, Richardson JE, Bult CJ, Mouse Genome Informatics Group.
  Mouse Genome Informatics: an integrated knowledgebase system for the laboratory mouse.
  Genetics 227(1):iyae031 (2024).
`;

async function main() {
  mkdirSync(outputDir, { recursive: true });
  const [cellosaurus, compounds, names, chemicalData, accessions, chebiReadme, hgnc, mgi] =
    await Promise.all([
      download(CELLOSAURUS),
      download(`${CHEBI}/compounds.tsv.gz`),
      download(`${CHEBI}/names.tsv.gz`),
      download(`${CHEBI}/chemical_data.tsv.gz`),
      download(`${CHEBI}/database_accession.tsv.gz`),
      download(`${CHEBI}/README`),
      download(HGNC),
      download(MGI),
    ]);
  const lists = {
    cellosaurus: {
      version: versionIn(cellosaurus, /^ Version: (\S+)/m),
      entries: writeList('cellosaurus.tsv.gz', cellosaurusEntries(cellosaurus)),
    },
    chebi: {
      version: versionIn(chebiReadme, /ChEBI Release:\s+(\S+)/),
      entries: writeList('chebi.tsv.gz', chebiEntries(compounds, names, chemicalData, accessions)),
    },
    hgnc: { entries: writeList('hgnc.tsv.gz', hgncEntries(hgnc)) },
    mgi: { entries: writeList('mgi.tsv.gz', mgiEntries(mgi)) },
  };
  writeFileSync(join(outputDir, 'CREDITS.md'), credits(lists));
  writeFileSync(
    versionsFile,
    `export const REFERENCE_LIST_VERSIONS = {
  cellosaurus: '${lists.cellosaurus.version}',
  chebi: '${lists.chebi.version}',
} as const;
`
  );
  for (const [list, { entries, version }] of Object.entries(lists)) {
    console.log(`${list}: ${entries} entries${version ? `, version ${version}` : ''}`);
  }
}

await main();

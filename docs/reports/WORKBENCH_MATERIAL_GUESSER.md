# Workbench: A Smarter Material Guesser

Plan for making the Materials guesser know what a material is, show the right fields for it, fill
in what is already known about it, and remember corrections across computers. Started 2026-11-29
with Evan. Nothing built yet. The export (slice 4) waits until this and a readiness sweep are done.

## Why

Evan: "I want this thing to be robust, exhaustive, and VERY VERY SMART … I don't want to work on
the export until we're totally sure we've covered everything we need to cover and have gone
through and fixed all the things so I can reliably build protocols."

**Judgment (2026-11-29).** The guesser (`utils/materials/materialGuesser.ts` and its lists) is a
rules-and-lists system that runs in the browser as you type:

- a hand-written lexicon of about 3,300 names over roughly 50 types (`materialLexicon.ts`), the
  509-dye list (`utils/fluors/fluorList.ts`), a vendor list, and target and cytokine lists;
- about 70 keyword rules (`materialGuessRules.ts`), "-mab" names as antibodies among them;
- readers that pull a catalog #, lot, RRID, accession, concentration, dilution, per-test volume or a
  DNA sequence out of the text, and a pasted-list splitter that reads key resources tables;
- lab memory: a corrected type, remembered fields and values, dyes and donors, saved in this
  browser only (`materialMemoryStore`, localStorage).

Its ceiling is coverage: anything off the lists and missed by the rules lands in Unsorted, and a
hand-written list will never be exhaustive. Memory also stays on one computer.

## Decided (2026-11-29, Evan)

- **What "smart" means, in order:** knows what it is (first); fills in known facts ("would be
  dope", "filling in as much information for me as possible is huge"); shows the right fields per
  type; learns, following him between computers; reads what was typed (wanted, but Evan doubts it
  can be kept consistent, so it is pinned by tests, below).
- **No AI anywhere,** in guessing or in learning.
- **Big public lists,** as long as the information is unlikely to change and nothing is forced:
  every filled value stays editable, and a guess never overrides what the scientist typed.
- **Kept on the Odysseus server,** looked up per name, so the browser downloads nothing extra.
  Stored as small as possible: only the fields we fill, compressed. Hosting is Railway's hobby plan,
  so the lists live in database tables and are queried, never held in memory.
- **Corrections are shared across the lab** and saved on the server (Evan is effectively the only
  user).
- **Mostly typed one at a time;** pasted lists matter too (vendor notes kept for their formatting).
- **No old material lists exist to test with** (they belonged to previous companies), so the test
  set is built from public sources.

## The lists, measured (2026-11-29)

Downloaded, trimmed to the fields we would fill, and compressed (`gzip -9`); the raw files were
discarded. Database size is an estimate until loaded.

| List                          | Entries | Compressed | Fills in                                                   | License     |
| ----------------------------- | ------- | ---------- | ---------------------------------------------------------- | ----------- |
| Cellosaurus (every cell line) | 169,026 | 2.1 MB     | Other spellings, species, sex, disease, kind of line, RRID | CC BY 4.0   |
| ChEBI (curated, 3-star)       | 62,037  | 2.4 MB     | Synonyms, molecular weight                                 | CC BY 4.0   |
| HGNC (human protein-coding)   | 19,299  | 0.4 MB     | Antibody targets, cytokines, recombinant proteins, aliases | CC0 (check) |
| MGI (mouse protein-coding)    | 22,697  | 0.5 MB     | The same, for mouse                                        | to confirm  |

About 5 MB compressed in all, roughly 100 MB in the database with its indexes (estimate). Only
Cellosaurus has a sensible smaller cut (the 19,508 lines a cell bank sells, 0.3 MB), but it drops
iPSC lines and lab staples such as DO11.10 and TC-1; Evan wants exhaustive, so the full lists.

**Checked against today's hand lists:**

- Cellosaurus knows 153 of the 159 hand-listed cell lines; it misses product and lab names
  (Expi293, ExpiCHO, HEK-Blue, MEFs, KPC, B16-OVA).
- ChEBI knows 119 of 138 drugs and 88 of 125 chemicals, but not lab shorthand or blends (BFA, CHX,
  GolgiPlug, pen/strep, Normocin, BSA, Tris-HCl, dNTPs, Milli-Q water, TRIzol).
- The gene lists know 214 of 318 targets and 125 of 143 cytokines; they miss immunology and
  reporter words (HLA-DR, MHC II, H-2Kb, TCRγδ, GFP, mCherry, PDGF-BB, IL-15/IL-15Rα).
- ChEBI's drug roles cannot decide "Drug or inhibitor" against "Chemical" on their own: brefeldin A
  and doxorubicin carry no drug role.

So there are two layers: **the hand lists stay and grow** to cover how scientists write things, and
**the big lists catch the long tail** and supply facts. The hand list wins where both match.

**Not covered by any open list checked:** antibody clones (clone to target, host and isotype) and
vendor product names (media, kits, beads). These stay hand-built.

## How a guess is made (after this work)

In order; the first that knows the name decides the type, and later sources can still add facts
the earlier one did not fill:

1. **Your corrections** (lab memory, on the server).
2. **The hand lists and rules** (lab language, in the browser, instant).
3. **The big lists** (on the server, asked a moment after typing pauses).
4. **Shape rules** (a catalog #, a sequence, an accession).
5. **Unsorted.**

The browser keeps guessing instantly from 1, 2 and 4 as now; the server's answer refines the
guess when it arrives. The browser's tokenizer stays the one place that splits text into candidate
names; it sends the candidates' keys and the server answers with exact matches (one indexed lookup,
no text search on the server).

**False matches are the main risk of big lists.** They hold many short or everyday names: gene
symbols such as CAT, SET, MAX and IMPACT, chemicals such as water and lead, cell lines named with
one or two letters. Rules, tested in phase A: a big-list name shorter than a set length must match
the whole text, everyday English words never match on their own, and a big list never overrides a
hand-list hit.

## Build plan

Each phase is built, tested, checked by Evan in the app and committed on its own.

### Phase A: the test set, the fields, and the hand lists

- **A test set of a few hundred realistic entries,** in the forms people write them: a vendor
  catalog line ("CD4 BV421 RPA-T4 BioLegend 300554"), a key resources table row, a bare name, a
  shorthand, a pasted list. Built only from public sources (vendor catalogs, published key
  resources tables), never from Evan's experiments. Each entry records the expected group, type and
  fields. The guesser must pass all of it; anything it later gets wrong becomes a new entry.
- **The right fields for every type,** walked through with Evan one group at a time (the parked
  "every type's fields fit what it shows and what a scientist needs").
- **The hand lists grow** to cover the misses above and whatever the test set finds.

### Phase B: the big lists on the server

- The trimmed lists are loaded into reference tables by an import script that can be rerun when a
  list is refreshed; the credit lines for CC BY lists go in the app's Help and the README.
- A lookup route takes candidate keys and returns matches; the Materials add bar and preview use it.
- This is the workbench's first server code; it follows the server exemplars in AGENTS.md.

### Phase C: fill in known facts

- A cell line gets its species, sex, disease, kind of line and RRID (the Cellosaurus accession is
  the RRID).
- A chemical or drug gets its molecular weight and synonyms.
- An antibody target, cytokine or recombinant protein gets its proper name and species.
- Dyes keep their laser and emission (already done).
- Every filled value is editable, and nothing already typed is overwritten.

### Phase D: corrections on the server, shared across the lab

- Lab memory moves from this browser to the server, kept per lab (per person for someone with no
  lab), and what this browser already remembers is uploaded once on first sign-in.

### Phase E: pasted lists

- Pasted lists run through the same test set, including vendor notes and key resources tables.

### After: the readiness sweep

Evan builds real protocols start to finish; every snag is logged and fixed before the export.

## Open, asked when its phase comes

- **The lab's own inventory as a source** (A or B): the Reagents, Supplies and Donors already in
  Odysseus could fill catalog #, lot and vendor for a material the lab holds. W90 lists the lab's
  inventory first, but the guesser does not read it today.
- **Suggestions while typing** (B): offer "HEK293T" while "HEK2" is typed, or only guess once a name
  is complete.
- **More chemical facts** (C): CAS number and formula are in ChEBI and small to add.
- **Where the list files live** (B): committed to the repo trimmed (about 5 MB, refreshed rarely), or
  downloaded fresh at deploy (no files in the repo, but the deploy depends on the sources being up).
- **Antibody clones** (C): a hand-built list of common clones, or leave clones as typed.

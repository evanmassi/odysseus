# Workbench: A Smarter Material Guesser

Plan for making the Materials guesser know what a material is, show the right fields for it, fill
in what is already known about it, and remember corrections across computers. Started 2026-11-29
with Evan. The export (slice 4) waits until this and a readiness sweep are done.

## Where it stands (resume here)

**Built and checked by Evan in the app (2026-11-29):** phase A step 1, every type's ranked fields
(committed `6f195fcc`); step 2, pinned Name and row-action columns with icon buttons, tidy and
remembered names, Known names while typing (`90b19776`); the benchmark of 261 public entries with
its fixes (type right on 258, fields on 613 of 635), "PD-1 (CD279)" targets, brand makers, a
vehicle moved out of the name, capitalized listed names, and typo suggestions.

**Also built and checked by Evan (2026-11-29, pushed on `feature/workbench`):** the MSD set and
Spots per well (`d36651a7`); kit parts nested under their kit (`0b873f1c`); a part's other fields
one click away (`23bd114a`); known kit contents, the kit's own copies of shared reagents, panel
analytes, the + Default menu and parts shown without the kit's subject (the commit after). Details
under "Kit parts nest under their kit" below.

**Also built and checked by Evan (2026-11-29, committed on `feature/workbench`):** donors take
Internal ID and Source ID (file version 19), lab memory keeps each field by its kind (what it is,
which lot or donor, or this run; lab memory version 4), and nested lists pin like the main rows.
Details under "Donors line up with the rest of the app" below.

**Built 2026-11-30, pushed on `feature/workbench`, checked by Evan in the app** ("they look
great"): phase B, the big lists, which now live **in the browser** so nothing
typed leaves the computer (`20f1e032`; Evan's rule below); phase C, cell line and chemical facts
(`d9d75388`) and 102 datasheet-verified antibody clones including Evan's BioLegend checks
(`28ff5fd3`, `f47c4528`); and the server no longer writes request contents into its log when a
request fails validation (field names only). To check in the app: open the workbench in Firefox,
type HeLa, swainsonine, Rapamycin, KG-1a, UCHT1 BV421 and OKT3 in the Materials add bar and read
the preview; the first use downloads the lists in a few seconds.

**The most important rule (Evan, 2026-11-30):** "There are donors that I don't want public and
there are certain undisclosed drugs/targets that I don't want made public and want to be kept
hidden THATS THE MOST IMPORTANT thing." Nothing from the workbench may reach the server readable;
an undisclosed target can be an ordinary gene name, so even "we don't store it" is not enough.
Every phase from here is designed so the server never sees the name.

**Known loose ends, not blocking:**

- BioLegend still refuses automated reads, so LEGENDplex and ELISA MAX contents rest on product
  page excerpts plus the 2012 ELISA MAX Deluxe manual (2026-12-02 pass: Matrix B3 for Human
  Inflammation Panel 1, matrix per panel, filter plate when the name says so, Deluxe substrate D
  or F per set instead of A + B). Check a printed manual if one is to hand. The human IFN-γ
  Quantikine kit (DIF50C / SIF50C / PDIF50C) was read in full from the 2020 insert: Assay Diluent
  RD1-63 and Calibrator Diluent RD5P. Kits list no plate sealers, by design.
- A set-aside part counts as missing, so + Default offers it again.
- A laptop that ran the dev server between `9e33927d` and `20f1e032` keeps three unused tables
  (`reference_entries`, `reference_names`, `reference_list_files`) and a `schema_migrations` row
  39; harmless, and dropped on the desktop.
- The quarterly refresh workflow only starts once the workbench is merged to `main`.
- Firefox asks once per computer and profile to "store data in persistent storage" (the
  `navigator.storage.persist()` call in `ReferenceListService`). Evan allows it and ticks Remember;
  kept because he is mostly the only user. If lab members find the prompt confusing, remove the
  call: without it Firefox may clear the public lists under disk pressure, costing a few-second
  re-download.

**Built 2026-11-30, pushed on `feature/workbench`, not yet checked by Evan in the app:** what
shows under the add bar is redesigned (Evan chose layout B of three mocked). It floats over the
Materials list in a panel the add bar's width, so the card no longer grows while typing; it opens
on focus and closes when focus leaves (picking a type keeps it open). Spelling fixes sit under
"Did you mean", apart from Known names, which are chips; a green square marks a name you renamed
something to before. Clicking a chip fills the box and keeps the chips in place, so the card can
be compared name by name. The guess is a card: type, "filed as", Enter to add, the fields at
their natural widths with labels above, and the reason; an amber edge when already listed. To
check: type hek2, cd3/cd28, UCHT1 and dasatiniib 10 mM, click between chips, and open the type
menu. Spelling fixes only check the hand lists, so swainsonin gets none (unchanged).

The workbench's floating panels now share one placement hook, `usePanelPosition` (was
`usePlacedBeside`), with a rule per caller: beside (calculation and well editors), below (step
suggestions, the add-bar panel). The name tray keeps its own, since it also watches its field grow.

**Built 2026-11-30, committed on `feature/workbench`, not yet checked by Evan in the app:** phase
D, redesigned under the privacy rule as a lab memory file Evan moves himself (details under
"Phase D" below). To check: Lab memory → Save lab memory to a file on one computer, then Load lab
memory from a file… on the other, and type a name the first computer had learned.

**Built 2026-12-01, pushed on `feature/workbench`, checked by Evan with a whole key resources
table:** phase E, pasted lists (details under "Phase E" below), with the lab memory rules and
the folded shared-colors table it led to. A protocol pasted before the fixes keeps its stale
values; re-paste into a fresh protocol to see the clean result.

**Built 2026-12-02, committed 2026-12-03 on `feature/workbench`, checked in the readiness sweep:** a pass over the recorded
misses took the typed benchmark from 25 to 2 and the paste benchmark from 15 to 0. Rules added:
an antibody target off the lists is read from the words left over (the name stays as typed); a
known clone written alone is the clone, not the target; phospho sites ride the target as
pT202/pY204 and are never a clone; CD marker pairs are targets and a clone list keeps every
clone; panels and cocktails keep their typed name; what follows "with" or "w/" adds to a thing
without deciding it; "Vector®" is the company; substrates are detection reagents; reference
genomes are datasets; MSD beside a drug is Merck Sharp & Dohme; Sigma, Vector and R&D catalog
shapes are read off the end of a name; abbreviated microbes are spelled out. Four expectations
now keep what was typed (phospho-S6, the tetramer specificity, the BD dye bought from Thermo
Fisher, C1q's species under Source sample). Left as misses: the "DB Biosciences" typo and
A-11001 implying Invitrogen (both would mean overriding or inventing a vendor). Gift wording
("A kind gift from …") is never a source (Evan: it was the example table's wording; he types
the source himself); an Addgene identifier fills Addgene, otherwise Source stays blank. Also: a kit part's name now edits as the short name
shown, the kit prefix kept out of sight.

**Next, in order:**

1. **The readiness sweep** (started 2026-12-03), which also checks the misses pass and the part
   rename in the app.
2. **The export.**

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
  browser only, one per account (`materialMemoryStore`, localStorage).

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
- ~~Kept on the Odysseus server, looked up per name, so the browser downloads nothing extra.~~
  **Reversed (Evan, 2026-11-30): the lists live in the browser, so nothing typed leaves the
  computer.** "There are donors that I don't want public and there are certain undisclosed
  drugs/targets that I don't want made public and want to be kept hidden THATS THE MOST IMPORTANT
  thing." An undisclosed target can be an ordinary gene name; the secret is that the lab types it,
  so the server must never see the name at all. Of three options (today's server lookup, a
  k-anonymous lookup sending a hash fragment shared by ~150 names, lookups in the browser) Evan
  chose the browser: "5MB is really not that much." See "Lookups move into the browser" under
  Phase B.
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
3. **The big lists** (in the browser, asked a moment after typing pauses).
4. **Shape rules** (a catalog #, a sequence, an accession).
5. **Unsorted.**

The browser keeps guessing instantly from 1, 2 and 4 as now; the big lists' answer refines the
guess when it arrives, looked up on the computer itself.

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

**Fields per type, decided with Evan (2026-11-29).** Every type gets its own ranked field order,
most important first; the table's columns follow it (today the group's shared fields come first,
so an antibody's Lot sits before its Target). A table mixing types follows the first type's order,
the others' own fields slotted in where they rank. **Bold** fields show when the material is added;
_(new)_ fields do not exist yet. **Short name comes first for every type,** its own column right after the name and shown
when any material is added (Evan: a long full name should not take up the display; the short
name is what the app shows). Every type below then ends with Expires, Storage, Panel, Molecular
weight, Hazard, Notes unless it lists Molecular weight earlier.

- **Antibodies & stains.** The "made here" fields (Recipe, Volume made, Made on, Made by,
  Sterile-filtered) leave this group. A conjugate that is a known fluor shows its color block
  beside it in Materials, as the Flow panel does _(new)_; an antibody keeps its Conjugate.
  - Antibody: **Target**, **Clone**, **Conjugate**, **Isotype**, Host species, Reactivity,
    **Laser**, **Amount**, Stock conc., **Source**, **Catalog #**, **Lot**, **Molecular weight**
    (Evan: shown so it gets filled), Expires, Storage, RRID, Application, Panel, Hazard, Notes.
  - Secondary reagent: **Target species and isotype**, **Conjugate**, **Laser** _(new)_, Host
    species, Cross-adsorbed, **Amount**, Stock conc., **Source**, **Catalog #**, **Lot**.
  - Isotype control: **Isotype**, **Conjugate**, **Laser** _(new)_, **Matched antibody**, Host
    species, **Amount**, Stock conc., **Source**, **Catalog #**, **Lot**.
  - Dye: **Target** (viability, DNA), **Laser**, **Fixable**, Excitation and emission, **Amount**,
    Stock conc., **Source**, **Catalog #**, **Lot**. A dye's name is its fluor.
  - Multimer: **Specificity** (the allele is written there, Evan), **Conjugate**, **Laser**
    _(new)_, **Amount**, **Source**, **Catalog #**, **Lot**.
  - Fc block: **Species**, **Amount**, **Source**, **Catalog #**, **Lot**.
  - Beads: **Purpose**, **Captures** _(new: anti-mouse, anti-rat)_, Beads per µL, **Source**,
    **Catalog #**, **Lot**.

- **Biological material.** "Made here" fields stay only on 3D culture, Virus or vector, Nucleic
  acid sample and Protein sample. Cell types keep the cell-count fields near the end (Total cell
  conc., Viability, Live cell conc., Volume, Total cells, Live cells).
  - Cell line: **Species**, **Tissue of origin**, Disease _(new)_, Sex _(new)_ (both filled from
    Cellosaurus), **Medium**, **Passage**, Genetic modification, Culture conditions, **Source**,
    **Catalog #**, **Lot**, RRID, Authentication date, Mycoplasma test date.
  - Primary cells: **Species**, **Tissue**, the donor's IDs up front (Evan: a donor not listed
    under the material is written right on it; the ID fields follow the donor alignment below),
    **Isolation method**, Collected, Frozen, **Source**, **Catalog #**, **Lot**, Consent or IRB.
  - 3D culture: **Species**, **Source line or donor**, **Matrix**, **Passage**, Days in culture.
  - Tissue: **Species**, **Tissue**, **Preservation**, **Donor or animal ID**, Collected, Section
    thickness, Source, Consent or IRB.
  - Body fluid: **Fluid**, **Anticoagulant**, **Donor ID**, Collected, Freeze-thaw count,
    Dilution, Source, Consent or IRB.
  - Organism: **Species**, **Strain**, **Genotype**, **Sex**, **Age**, **Source**, **Catalog #**,
    Animal or cohort ID, Protocol number.
  - Microbial strain: **Species**, **Strain**, **Genotype**, **Antibiotic resistance**, Stock ID,
    OD at use, Source, Catalog #.
  - Virus or vector: **Virus type**, **Construct**, **Titer per mL**, Serotype or pseudotype,
    Biosafety level, Source, Catalog #, Lot.
  - Nucleic acid sample: **Nucleic acid**, **Source sample**, **Stock conc.**, A260/280, RIN.
  - Protein sample: **Source sample**, **Stock conc.**, Lysis buffer.
- **Chemicals & proteins.** No "made here" fields in this group (Evan: the stock concentration
  is what matters; when it was made is lab bookkeeping). ChEBI fills CAS number and formula as well
  as molecular weight (Evan: "would be dope"); both are small to add.
  - Chemical: **CAS number**, **Molecular weight**, Formula, **Purity**, **Hazard** (moved up,
    Evan), Grade, Stock conc., **Source**, **Catalog #**, **Lot**.
  - Drug or inhibitor: **Target**, **Stock conc.**, **Vehicle**, **Final conc.**, **Molecular
    weight**, CAS number, **Source**, **Catalog #**, **Lot**.
  - Recombinant protein: **Species**, **Tag**, **Carrier-free**, **Stock conc.**, **Final conc.**,
    Activity (per lot), Expression host, **Molecular weight**, **Source**, **Catalog #**, **Lot**.
  - Enzyme: **Activity**, **Reaction buffer**, Stock conc., **Source**, **Catalog #**, **Lot**.
  - Antibiotic or selection agent: **Purpose**, **Final conc.**, **Source**, **Catalog #**,
    **Lot**.
  - Transfection reagent: **Ratio to nucleic acid**, **Vol./well**, **Source**, **Catalog #**,
    **Lot**.
  - Stimulant: **Target or pathway**, **Final conc.**, **Duration**, Stock conc., **Source**,
    **Catalog #**, **Lot**.
  - Peptide: **Sequence**, **Stock conc.**, Modifications, Purity, Molecular weight, **Source**,
    **Catalog #**, **Lot**.
  - Standard: **Top conc.**, **Reconstitution volume**, **Source**, **Catalog #**, **Lot**.
  - Detection reagent: **Detection**, **Read wavelength**, **Source**, **Catalog #**, **Lot**.
  - Solvent: **Grade**, Purity, **Hazard**, **Source**, **Catalog #**, **Lot**.
- **Media, buffers & solutions.** "Made here" fields stay on Medium, Buffer and Stock solution only.
  - Medium: **Base medium**, Glucose, Glutamine, Phenol red, **Source**, **Catalog #**, **Lot**,
    then the "made here" set.
  - Buffer: **Strength** (1×, 10×), **Calcium and magnesium**, **pH**, Amount, **Source**,
    **Catalog #**, **Lot**, then the "made here" set.
  - Supplement: **Final conc.**, **Heat-inactivated**, **Source**, **Catalog #**, **Lot**.
  - Stock solution: **Stock conc.**, **Solvent**, **Made on**, Aliquot ID, Made by.
  - Fix or perm: **Fixative or detergent**, **Strength** _(new, Evan: 10× and 4× stocks)_,
    **Stock conc.**, **Time**, **Source**, **Catalog #**, **Lot**.
  - Coating or matrix: **Matrix**, **Coating conc.**, Protein conc. (per lot), **Source**,
    **Catalog #**, **Lot**.
  - Mounting medium: **DAPI**, **Hardening**, **Source**, **Catalog #**, **Lot**.
- **Kits & assays.** Kit: **Kit version**, **Components used**, Protocol version, **Source**,
  **Catalog #**, **Lot**. Evan will run a lot of MSD assays: Meso Scale Discovery is known as a
  vendor and the QuickPlex reader as an instrument, but none of their product lines (V-PLEX,
  U-PLEX, R-PLEX, S-PLEX), Read Buffer T, diluents, SULFO-TAG reagents or MSD plates; no open list
  holds vendor catalogs, so they are hand-built in this phase.
  - Immunoassay kit _(new type, Evan: MSD and LEGENDplex work ahead)_: **Analytes**, **Species**,
    **Sample dilution**, **Standard top conc.**, Standard lot, Spots per well (MSD only, one click
    away), Kit version, Protocol version, **Source**, **Catalog #**, **Lot**. It covers MSD
    (V-PLEX, U-PLEX, R-PLEX, S-PLEX), ELISA (DuoSet, Quantikine, ELISA MAX), LEGENDplex,
    Luminex and Milliplex, CBA and AlphaLISA; plain Kit keeps BCA, RNeasy, CellTiter-Glo and
    the like.
- **Molecular biology.** "Made here" fields stay offered on Plasmid only (Evan: preps may be made
  here), never shown at the start.
  - Oligo: **Sequence**, **Target gene**, **Stock conc.**, Modifications, Purification, Tm,
    **Source**, **Catalog #**, **Lot**.
  - Probe: **Assay ID** _(new, a TaqMan assay ID)_, **Target**, **Reporter and quencher**,
    Sequence, **Source**, **Catalog #**, **Lot**.
  - Plasmid: **Insert**, **Backbone**, **Resistance**, **Stock conc.**, Repository ID, Sequence
    verified, **Source**.
  - siRNA or guide RNA: **Target gene**, **Sequence**, **Stock conc.**, **Source**, **Catalog #**,
    **Lot**.
  - Master mix: **Chemistry**, **Vol./reaction**, **Source**, **Catalog #**, **Lot**.
  - Ladder: **Size range**, **Amount loaded**, **Source**, **Catalog #**, **Lot**.
- **Supplies.** No chemical fields (Stock conc., Molecular weight, Hazard, "made here"); each type
  ends with **Source**, **Catalog #**, **Lot**, Storage, Notes.
  - Plate: **Format**, **Surface**, **Color**, **Bottom**, Sterile.
  - Tube: **Volume**, **Material**, Low-binding, Sterile.
  - Flask or dish: **Size**, **Surface**, Vented.
  - Tips: **Volume**, **Filtered**, Low-retention.
  - Filter: **Pore size**, **Membrane**, Format.
  - Column or cartridge: **Chemistry**, Capacity.
  - Slide or coverslip: **Size**, **Coating**, Thickness.
  - Gel: **Percentage**, **Wells**, Chemistry.
  - Membrane: **Membrane type**, **Pore size**.
- **Equipment and Software & data** stay as they are (Evan).
- **Checked before building (2026-11-29, decided with Evan):**
  - A Materials table holds a whole group, so each **group** has one ranked column order: its
    main type's order first, the other types' own fields slotted in where they rank. Today the
    order follows whichever row comes first. Columns are only the fields some row shows, and
    shared fields (Target on antibodies and dyes) share one column, so a mixed table grows by a
    few columns at most; checked in the app once built.
  - A field a type no longer offers keeps showing on any material that already has a value in it,
    so nothing in a saved file disappears from view.
  - **Recipe stays offered** wherever a material can be mixed from others (every group but
    Supplies, Equipment and Software), never shown at the start: it is where a recipe's
    ingredients are built, not only a note. The rest of the "made here" set (Volume made, Made on,
    Made by, Sterile-filtered) is offered only where decided above, and filling a recipe no longer
    shows Made on by itself (Evan: "made here doesn't really matter that much" as long as the
    recipe reads clearly).
  - **Pins are kept.** Starting fields a scientist pinned for a group stay; they are put in the
    group's ranked order and the starting fields decided here are added to them.
  - **Source is who made it** (Evan: "no one cares if you bought through Fisher if it came from
    BioLegend"). The inventory records a manufacturer and a vendor separately; the workbench keeps
    one Source with its Catalog #, and if it ever reads the inventory it takes the manufacturer and
    the manufacturer's catalog #, never the vendor's.
  - **New type: Cell isolation kit** (Kits & assays, EasySep, MACS and the like): **Target cells**,
    **Selection** (positive, negative or depletion), **Species**, Starting sample, Separation
    (magnet or column), **Source**, **Catalog #**, **Lot**.
  - RBC lysis buffer files as Buffer; blocking reagents as Supplement (human AB serum) or Buffer
    (a BSA blocking buffer).
- **Donors line up with the rest of the app (Evan, 2026-11-29, to design on its own).** The
  inventory's donors carry a **Source ID** and an **Internal ID**, usually different; the
  workbench has one Donor ID (the field, the donor list under a cell material, lab memory keyed by
  it, plate tooltips). The workbench takes both IDs, and how a vendor's Catalog # and Lot relate
  to them is settled (Evan): it depends on the vendor (the lot, the catalog # or neither may be the donor ID), so the workbench identifies a donor by its Source ID and Internal ID only, and Catalog # and Lot are recorded beside them but never relied on. This touches donors across the workbench, so it is designed and
  built as its own step, not folded into the field order.
  - **Decided (Evan, 2026-11-29).** Today's Donor IDs become Internal IDs: they are the lab's own
    designation ("D2044.PBMC" was made from a lot ending in 2044, related to the vendor's numbers
    but distinct). Where one ID is shown and a donor has both, it is the Internal ID, the one on
    the vial and in the records. Tissue's "Donor or animal ID" becomes the two IDs as well (the
    species tells an animal from a person).
  - **Decided by Claude, open to Evan's veto in the app.** A donor list row reads Internal ID,
    Source ID, Source, Lot / vial, then the counts (the order is Evan's). Primary cells, Body fluid and Tissue start with Internal ID and Source ID where Donor ID
    was. A donor is remembered when it has either ID, and Used before and a well value find it by
    its name or either ID. The well hover reads "ID D2044.PBMC", or "Source ID …" when that is the
    only one. 3D culture's "Source line or donor" and Organism's "Animal or cohort ID" stay: one
    names a line or donor, the other an animal group.
  - **Built (2026-11-29, file version 19, checked by Evan).** `INTERNAL_ID_FIELD` and
    `SOURCE_ID_FIELD` in `materialCatalog.ts`; `donorIdsOf` in `materialDonors.ts` gives a donor's
    IDs, Internal first, and the hover, Used before, well values and lab memory all read it. Lab
    memory keeps a donor under its first ID and drops an older entry sharing either ID, so a donor
    remembered by its Source ID and later given an Internal ID is kept once. Donor ID values moved
    to Internal ID and a shown or pinned Donor ID became both IDs: Evan's two protocols (8 IDs,
    v18 copies in `Old versions/Version 18`) and the four samples by a throwaway script, lab memory
    by its version 3 step, once on each computer. 981 client tests.
  - **Cell counts are never remembered (Evan, 2026-11-29: "it changes too frequently").** Lab
    memory had kept every field of a donor row and of a cell material, so Total cell conc.,
    Viability, Live cell conc., Vol., Total cells and Live cells came back in the next protocol.
    They are no longer learned, on donor rows or on any Biological material, and the version 3
    step clears the ones already kept. Cells per vial stays remembered: it describes the vendor's
    vial, not a measurement. 982 client tests.
  - **What lab memory keeps, by kind (Evan, 2026-11-29: "some things need to be smarter about WHAT
    information gets saved").** Memory had kept every value of a material under its name, so a
    new PBMC came with D4007 and lot 4007. Every field now has a scope: `material` (what it is,
    back whenever the name is typed), `lot` (which bottle or donor: Lot, Expires, both IDs, Stock
    conc., Collected, Made on and the like; kept in lab memory's `lots` under the material's name
    and filled only when that lot or ID is entered; entering a different remembered lot swaps in
    its facts, leaving a known lot for an unknown one clears the old lot's facts) or `run` (this
    experiment: amounts, dilutions, final and top concentrations, cell counts, volumes per well,
    passage, notes; never kept). Custom fields are `material`. The protocol file's own
    `lotMemory` is gone (lab memory's lots do its job; both of Evan's files had it empty). Built
    into file version 19 and lab memory version 4. 985 client tests.
  - **The kinds are not a hard rule (Evan, 2026-11-29):** "the source of PBMCs … can change.
    There's a little bit of subjectivity." Decided: smarter defaults are enough for now. On
    Primary cells, Tissue and Body fluid, Source and Catalog # go with the lot or donor; a cell
    line's stay with its name. A wrong fill of "what it is" costs one retype, after which memory
    keeps the new value; stale numbers are the harm, and those are never kept. Letting the
    scientist set a field's kind per material (a field menu reading "with the name", "with the
    lot", "not kept") was offered and set aside until a default proves wrong in use.
  - **Found by Evan in the app (2026-11-29).** A recalled donor brought back its Total cell conc.:
    his browser had picked up an in-between build that marked lab memory version 3 before counts
    were cleared, so the cleanup step now runs at version 4 (it is safe to repeat). Picking a
    remembered donor whose name is already listed ("D4007" with Internal ID `D4007` beside a
    remembered "D4007" with `D4007.PBMC`) added a second row; it now fills the listed row's
    blanks instead (`recallDonor`), which also lets a plate name added first take its remembered
    IDs. 988 client tests; all of this checked by Evan.
  - **Nested rows pin like the main rows (Evan, 2026-11-29: "we do it the way the main row
    ALREADY DOES IT").** The donor list's Add field moved from its heading into a pinned last
    column, its Name column is pinned, and Remove is the main row's icon button in a pinned
    action cell. The kit Parts list and a part's field strip pin the same way. The Add field and
    Remove buttons are one component each (`WorkbenchMaterialAddFieldButton`,
    `WorkbenchMaterialRemoveButton`), used by the main table and every nested list, and the
    shared `row-pinned-start` / `row-pinned-end` rule now covers header cells too.

**Step 1 as built (2026-11-29, no file change).** Each type is a ranked field list with its
starting fields marked (`materialCatalog.ts`: `materialType`, `starts`, a tail per group), and
each group has one column order merged from its types (`columnOrderOf`: a later type's own field
lands just before the next field it shares). `materialColumns` and the field picker follow it. A
field a type no longer offers stays while it holds a shown value (`materialFields`), and is
dropped when the scientist changes the type (`offeredMaterialFields`). Pins saved before this get
the new starting fields once (lab memory version 2, `withDefaultStartingFields`). Filling a recipe
no longer shows Made on. A blank Amount now reads as missing ("needs a dil."), since Amount shows
from the start. A conjugate that is a known fluor shows its color square in Materials
(`fluorEmissionColor` moved beside the fluor catalog). Immunoassay and isolation kit names in the
hand list, and "ELISA", "multiplex", "V-PLEX" and "isolation" in a name, file under the new types.
**Stock conc. shows from the start** on everything diluted from (Evan: "a KEY piece of information
I need for my assays … one of the most important for doing math"): every stain type (after its
Amount), Chemical (after Molecular weight), Drug or inhibitor, Recombinant protein, Enzyme,
Antibiotic or selection agent and Stimulant (before their Final conc.), Peptide, Stock solution, Fix
or perm, Oligo, siRNA or guide RNA and Plasmid; it stays offered, one click away, on every other
non-supply type. A blank Stock conc. reads as missing in the flow math. Not yet: the Spots per well choices wait on the MSD lookup.

**Found by Evan in the app (2026-11-29), next in phase A:**

- **The name is tidied.** Today the name is what was typed, less any catalog #, lot or vendor.
  An antibody becomes target and conjugate ("CD4 BV421"; the clone, catalog # and lot go only to
  their fields), a name found on a list takes its official spelling ("zombie NIR" → "Zombie NIR"),
  and anything unknown is kept as typed. Reactivity gets a short form in the name rather than a
  spelled-out one (Evan; the form, such as hCD4, is decided when built). A name the scientist edits
  is never tidied again, and lab memory **remembers the edit** so the same text comes back their way
  (Evan: "yes it should remember").
- **Suggestions while typing** (the open question for phase B, answered): the add box offers what
  the guesser already knows, picking one fills its official name and facts; the big lists join it
  in phase B.
- **Table width:** Add field and each row's actions (Add donors, Move to…, Set aside, Remove) sit in
  the last column after Used in, so a wide table hides them; the proposal pins Name on the left and
  that column on the right, as Values pins its name column. Approved from the mock
  (`materials-table-actions.html`, Today / Pinned): Evan, "the pinned layout makes sense".

**Step 2 as built (2026-11-29, no file change, checked by Evan, `90b19776`):**

- **Pinned columns.** Name is pinned left and the action column (Add field, Add donors, Move to…,
  Set aside, Remove) right, in the main Materials tables (`row-pinned-start`, `row-pinned-end` in
  `row-glow.css`). A pinned cell is solid so the scrolling fields pass under it, and repeats the
  row's zebra tint, hover glow and left stripe on top, and the new-row flash (`flashFresh`), so a
  highlighted row reads as one band.
- **Found by Evan in the app and fixed the same day:** pinned cells were a different shade (the
  card's inner surface is a see-through black over the card color, which the first fill missed
  and then doubled); they now paint the same two layers, solid (`--row-pinned-surface` on the
  Materials table). The header's dividing line runs under the pinned headers too (drawn above the
  header cells). A table's column order follows the type most of its rows are, ties going to the
  group's listing order (`columnRank`), so a table of drugs reads Target, Stock conc., Vehicle,
  Final conc. instead of the Chemical order. Row actions are icon buttons with their label as the
  tooltip (Evan): Add Donors, Set aside, Remove; Move to… stays a small dropdown.
- **Tidy names.** An antibody is named for its target and conjugate, reactivity as a prefix
  (Evan, option A: h for human, m for mouse, r for rat; no short form is used for other species,
  which stay in Reactivity only), so "anti-human CD3 FITC UCHT1" is "hCD3 FITC"; a target takes its
  listed spelling or capitals ("cd8" → "CD8"). A name typed as a whole listed name takes the list's
  spelling ("zombie nir" → "Zombie NIR", "hela" → "HeLa"); anything else is kept as typed.
- **Your names remembered.** Finishing an edit of a material's name remembers it in lab memory
  (`names`, `rememberName`), and the guesser gives it back when the same thing is typed again,
  in the preview and on adding.
- **Known names while typing.** Under the add box, up to six listed names (yours first) that start
  with, then contain, what is typed; clicking one puts it in the box (`knownNameSuggestions`,
  `WorkbenchMaterialNameSuggestions`, patterned after the Calculations "Often added" row).

**Decided with Evan (2026-11-29), for the benchmark fixes:**

- **A target with a common name reads common name first, CD number after:** "PD-1 (CD279)" (Evan:
  "showing the CD number where applicable is quite useful for people"). A marker usually called by
  its CD number stays just that (CD4, CD8, CD25). The antibody's tidy name uses the common name
  alone ("PD-1 BV421") so it stays short; the Target field carries both.
- **Known names from lab memory are not needed** (Evan: nearly everything should already be known);
  remembered renames already cover a spelling he wants to keep.
- **Benchmark, first run:** 261 public entries (vendor pages and open-access key resources tables,
  every catalog # and RRID copied from its source), type right on 215 (82%); gaps grouped as dyes
  sold as kits, a concentration in the text derailing the type, unknown lab shorthand, mis-read
  types (PBMC as Body fluid, MicroBeads and V-PLEX as plain Kit, iPSC lines as Primary cells),
  antibody formats (mass-cytometry metals, "clone X/BV785", secondaries' targets, multimers),
  source and catalog # reading (vendor spellings not merged, catalog # before an RRID), and CAS
  numbers and a drug's target never read. Some misses were the test set's own (AF488 against Alexa
  Fluor 488, a target on recombinant proteins), to be lined up with the app's fields first.

**Benchmark fixes as built (2026-11-29, no file change).** The 261 entries live in
`utils/materials/fixtures/guesserBenchmark.tsv`, lined up with the app's fields (a secondary's
target is Target species and isotype, a multimer's is Specificity, kits and Fc block read Species,
instruments Manufacturer, AF488 reads as Alexa Fluor 488); `guesserBenchmark.test.ts` records every
miss in `guesserBenchmark.misses.txt`, so a regression fails the test and a fix shows as a removed
line. **Type right on 258 of 261 (was 215), fields right on 613 of 635.** What changed:

- Lists: the plain Kit list lost MSD, V-PLEX and MicroBeads to the new kit types; "-80" (a freezer
  that matched "pH 8.0") became "-80 freezer"; PBMC's long form, iPSC and hESC lines as Cell lines,
  rapa, puro, Cell Activation Cocktail, ImmunoCult as a Stimulant, 2-NBDG, RetroNectin as Coating,
  VECTASHIELD Vibrance, Cell-ID Intercalator, DiOC6, TruStain spellings, genome builds as Datasets,
  and therapeutic antibody brands (Keytruda, Opdivo…).
- Rules: a multimer, ladder, master mix, peptide, capture beads, immunoassay kit or cell isolation
  kit word decides the type over any listed word; a cell isolation needs a cell word ("T cell
  isolation", not "RNA isolation"); hybridoma means Cell line; "enterotoxin" means Stimulant; a kit
  of a dye or a fix/perm set is that, not a Kit; a mouse strain (C57BL/6, BALB/c, NSG) or "K.
  pneumoniae" reads as an organism or microbe when nothing listed matches; "antibody",
  "monoclonal" or "polyclonal" means Antibody; "Normal Rabbit IgG" is an isotype control;
  "anti-APC" is a secondary.
- Reading: a concentration "in DMSO" no longer makes a mix (a mix needs a medium or buffer base),
  and a solvent is never the material when something else is named; mass-cytometry metals (144Nd,
  89Y) are conjugates; "clone X/BV785" splits; a clone in parentheses wins; isotype controls gain a
  Clone field and read MOPC-21 and friends; CAS numbers are read; long dashes read as hyphens; a
  catalog # before "(RRID…)", after any known vendor, or trailing with five or more digits is read;
  vendor spellings merge (Becton Dickinson, BD Pharmingen and BD Horizon are BD; Integrated DNA
  Technologies is IDT) and seven vendors were added; a vendor that is part of a longer known name
  stays in the name; brands fill in their maker when no vendor is written (LEGENDplex, TruStain,
  Zombie → BioLegend; EasySep → STEMCELL; UltraComp, Dynabeads → Invitrogen; V-PLEX → MSD…);
  species is read for any type that has a Species field; a drug's target from "mTOR inhibitor"; a
  stimulant's CD3/CD28.
- Targets read common name first: "PD-1 (CD279)" for 27 named markers (`MARKER_COMMON_NAMES`); the
  antibody's tidy name uses the common name.
- **Left as known misses (25):** knowledge the big lists or a protein list would bring (DNA-PKcs,
  phospho-S6, GAPDH as a gene, K. pneumoniae spelled out, Native C1q, tagBFP), real ambiguity
  (Keytruda's "MSD" is Merck, not Meso Scale; a BD product listed under its distributor; pSPAX2 "a
  kind gift"), typos ("DB Biosciences"), and formats too rare to rule for (FastImmune CD28/CD49d,
  a Vβ screening panel, "CD28.2" as a clone). All but two were fixed or settled on 2026-12-02 (see
  "Built 2026-12-02" above).

**Found by Evan in the app and fixed the same day:** "dasatinib 10 mM in DMSO" was named
"dasatinib in DMSO". An "in <solvent>" at the end (also "in 10mM DMSO", the amount kept) now goes to Vehicle (and Solvent, for a stock
solution) and leaves the name, so the listed spelling takes over; a listed name written all in
lowercase gets a capital first letter as a list label (Evan: "Dasatinib"; names with their own
capitals, HeLa or iPSCs, stay). A mistyped word five letters or longer gets the listed spelling as a
clickable Known name ("dasatiniib" offers dasatinib, keeping the rest of what was typed); nothing is
corrected silently (Evan chose the suggestion).

**MSD set as built (2026-11-29, no file change, decided with Evan).** Every name was checked
against a vendor or core-facility page first. Read Buffer T and MSD GOLD Read Buffer A and B are
Detection reagents, and Detection gains an Electrochemiluminescent choice. Diluent 2, 3, 11, 33,
42, 43 and 45 and Blocker A, B and D-R are Buffers. SULFO-TAG is a known conjugate: a SULFO-TAG
detection antibody is an Antibody, SULFO-TAG streptavidin a Secondary reagent, and the SULFO-TAG
NHS-Ester a Chemical. MULTI-SPOT and MULTI-ARRAY plates are Plates, MESO SECTOR S 600, QuickPlex SQ
120MM and SECTOR Imager 2400 and 6000 are Instruments, and Discovery Workbench and Methodical Mind
are Software. All of them fill in MSD as Source. Spots per well is a 1 / 4 / 7 / 10 pick list on
the Immunoassay kit and, one click away, on Plate; "10-spot" in a name fills it. An MSD reagent
catalog # (R51BB) at the end is read, and a well count right after a vendor ("MSD 96-well plate")
is the plate's Format, no longer its catalog #. Twelve benchmark entries were added, all right.

**Kit parts nest under their kit (required, Evan 2026-11-29; to design on its own).** Today every
material is its own row in its group's table, so an MSD kit's plate, diluents, detection antibodies
and read buffer would land in four different tables beside the kit. Evan: parts that come in a kit
sit under that kit, or the tables clutter. The likely shape: kit parts share the kit's catalog #
and lot and show under the kit row, and only reagents bought on their own get their own rows. This
changes how the Materials tables work, so it is designed and built as its own step, before the
donor IDs.

- **Decided (Evan, 2026-11-29):** parts stay full materials (still picked as a diluent or named in
  a step) and show under their kit on a tree rail, as donors do under a cell material. Under the kit
  the parts show a short fixed set of columns (Name, Type, Lot, Used in), the rest one click away.
  A part gets there by an Add part button on the kit row or by Move to… kit on a loose material.
  A kit's usual parts should already be known when it is added ("ideally it would have all that
  information already known"), with parts added, removed or changed per experiment; every part
  tracks its own lot.
- **Known contents, three layers (Evan, yes):** a hand-built list of usual parts per kit line from
  the vendors' public kit inserts; a kit's parts as edited remembered by its catalog # in lab
  memory, so it comes back that way; each part showing the kit's lot greyed until it has its own.
  Kit lines first: MSD (V-PLEX, U-PLEX, R-PLEX, S-PLEX), LEGENDplex, R&D Systems DuoSet and
  Quantikine ELISA, the other research cytokine ELISA lines (Invitrogen Uncoated ELISA, Mabtech
  ELISA Pro, BioLegend ELISA MAX; Evan's "Roche" IFN-γ ELISA is one of these, Roche selling only
  the clinical Elecsys), EasySep and MACS isolation kits. Mock: `kit-parts-nesting.html` (Today /
  Nested), approved by Evan ("the nested look seems right").
- **Built in two commits:** first the nesting (a part records its kit, saved files without it open
  unchanged; parts leave their group's table for the kit's; + Part and Move to… kit; the kit's lot
  greyed; set aside or remove takes the parts after asking), then the known contents.
- **Nesting as built (2026-11-29, checked by Evan).** A material records its kit
  (`kitId`, optional, so older files open unchanged; `materialKits.ts`). A kit's parts show under
  its row in a Parts list on a tree rail (`WorkbenchMaterialKitParts`), each part a normal material
  row with Name, Type, Lot and Used in, so it still edits, retypes, sets aside and removes in place.
  The Add Part icon on a kit row opens the list with its add box (a typed name that matches a loose
  material moves that one in, otherwise the guesser makes a new one); Move to… on a loose row now
  offers kits as well as donor lists. A part with no lot of its own shows the kit's lot greyed.
  Setting a kit aside takes its parts along and restoring brings them back; removing a kit with
  parts asks first, and Undo puts all of them back. A kit retyped out of Kits & assays lets its
  parts go back to their own tables. Committed `0b873f1c`; the list header reads "Parts · 6"
  (Evan).
- **Kit contents researched (2026-11-29, from vendor inserts; not built).** Supplied parts only;
  "required, not supplied" kept apart.
  - V-PLEX (K15049D insert 18094-v6): panel plate (10-spot), Calibrator Blend, one SULFO-TAG
    detection antibody per analyte (50X), Diluent 2 and Diluent 3, Read Buffer T (4X) for SECTOR
    plates or MSD GOLD Read Buffer B for QuickPlex Ultra plates. Diluents vary by panel (Cytokine and
    Chemokine Panel 1: Diluent 43 + 3; Vascular Injury Panel 2: Diluent 100 + 101). V-PLEX Plus adds
    Controls 1–3, Wash Buffer (20X) and plate seals.
  - U-PLEX (Biomarker Group 1, 18158-v11): U-PLEX plate, Linkers (one per spot), Analyte-Specific
    Antibody Sets, Calibrator, Diluent 57, Diluent 3, Stop Solution, MSD GOLD Read Buffer B.
  - R-PLEX: Antibody Set is Biotin capture antibody, SULFO-TAG detection antibody (100X),
    Calibrator (20X); the Assay adds a GOLD Small Spot Streptavidin plate, Diluent 100, the assay and
    antibody diluents named per analyte, GOLD Read Buffer B.
  - S-PLEX (K15396S, 18273-v3.1): Coating Solution, TURBO-BOOST antibodies per analyte, Calibrator
    Blend, Blockers S1 and S2, Enhance E1–E3, Detect D1 and D2, Diluents 58, 59 and 100, GOLD Read
    Buffer B, S-PLEX plate; the insert marks which parts share the kit lot.
  - DuoSet (DY206): capture antibody, biotinylated detection antibody, standard, Streptavidin-HRP;
    no plates or buffers (the Ancillary Reagent Kit, sold apart, has them).
  - Quantikine (D6050B): pre-coated microplate, standard (2), conjugate, Assay Diluent RD1W,
    Calibrator Diluent RD5-3, Wash Buffer Concentrate, Color Reagents A and B, Stop Solution, plate
    sealers; RDxx diluents vary by analyte.
  - Invitrogen Uncoated ELISA (88-7316): capture and detection antibody concentrates (250X),
    standard, Coating Buffer (10X PBS), 5X ELISA/ELISPOT Diluent, Streptavidin-HRP (100X), TMB,
    plates in some catalog suffixes; a batch code on each vial.
  - Mabtech ELISA Pro (3420-1HP-2): precoated strip plates, standard, detection antibody, SA-HRP,
    reconstitution buffer A8, wash buffer (20x), ELISA diluent, SA-HRP diluent, TMB, stop solution,
    plate covers.
  - EasySep: the selection cocktail plus Dextran RapidSpheres (50103 negative, 50100 positive).
  - MACS: MicroBeads (lyophilized come with Reconstitution Buffer); isolation kits are a
    Biotin-Antibody Cocktail plus a MicroBead Cocktail.
  - LEGENDplex and ELISA MAX: BioLegend's site refused automated reads, so these are from search
    excerpts only and need checking before use.
- **Decided for known contents (Evan, 2026-11-29):** one detection-antibodies row with the
  analytes listed, not one per analyte; MSD GOLD Read Buffer B for every MSD kit (Evan mostly runs
  U-PLEX IFN-γ on it); "required, not supplied" items left out; LEGENDplex and ELISA MAX built from
  the excerpts and fixed later.
- **Known contents as built (2026-11-29, checked by Evan).** `kitContents.ts` lists the
  supplied parts per kit line, most specific first (V-PLEX by panel for its diluents, U-PLEX single
  assay against a multiplex group, R-PLEX antibody set against the assay), each with its type; a
  kit-specific part is named for what the kit measures ("IFN-γ calibrator", from the kit's name less
  brand, species and kit words), a shared reagent by its vendor name (Diluent 3, MSD GOLD Read
  Buffer B). Adding a kit (typed or pasted) brings its parts under it with the kit's Source; a part
  whose name is already listed gets the kit's own copy (Evan), named with the kit's subject first
  ("Proinflammatory Panel 1 Diluent 3", not in parentheses, which read as notes and would match the
  plain name) or numbered when that is taken too; antibodies take the kit's Analytes as Target. The
  guesser fills a kit's Analytes: the panel lists for V-PLEX Proinflammatory, Cytokine and
  Chemokine Panel 1 (human), S-PLEX Proinflammatory Panel 1 (human) and LEGENDplex Human
  Inflammation Panel 1, checked against vendor and lab listings; a single-analyte kit's subject
  otherwise (U-PLEX IFN-γ reads IFN-γ). A **+ Default · N** button in the Parts header (Evan's
  word; a row of chips under the add box was "cumbersome") opens a menu of every default part the
  kit lacks, Add all first, a kit's own copy counting as present; so a remembered list never hides
  the vendor's (found by Evan: a test kit's remembered three parts replaced the V-PLEX defaults).
  Under the kit, a part and a Default choice show without the kit's subject in front ("Diluent 3",
  "Calibrator"; Evan: "annoying to read and hard to scan"); the full name stays the material's
  name, so steps and Dilutions still tell two kits' copies apart.
  Lab memory keeps each kit's part names by catalog # (by name without one, `kitParts`), so a kit
  added again comes in as last left; memory saved before this loads with none.
- **A part's other fields, one click away (checked by Evan, `23bd114a`).** An arrow at the
  end of each part row opens a strip under it with every field the part shows (all but Lot,
  already in the row), editable in place and tabbed through, with its own Add field. The field
  cell drawing moved out of the row (`WorkbenchMaterialFieldCell`, `WorkbenchMaterialEditableCell`)
  so the row and the strip share it.

### Phase B: the big lists on the server

- The trimmed lists are loaded into reference tables by an import script that can be rerun when a
  list is refreshed; the credit lines for CC BY lists go in the app's Help and the README.
- A lookup route takes candidate keys and returns matches; the Materials add bar and preview use it.
- This is the workbench's first server code; it follows the server exemplars in AGENTS.md.
- **Investigated (2026-11-29).**
  - **Licenses, read from each site:** Cellosaurus CC BY 4.0 (cite Bairoch 2018, J. Biomol. Tech.
    29:25-38); ChEBI CC BY 4.0 (cite Malik et al. 2025, NAR, doi 10.1093/nar/gkaf1271); HGNC CC0
    (credit recommended, not required); MGI CC BY 4.0 (its copyright page; citation page to read
    when the credits are written). All allow trimmed copies in the repo with credit.
  - **Downloads:** Cellosaurus `cellosaurus.txt` (ftp.expasy.org/databases/cellosaurus); ChEBI
    flat files (all-star, filter to 3-star) or the 3-star SDF; HGNC complete set TSV (pipe-split
    aliases and previous symbols, `locus_group` for protein-coding); MGI `MRK_List2.rpt`
    (symbol, name, pipe-split synonyms, marker type). Field codes and file names are confirmed
    against the files when the trim script is written. The trimmed copies from the size check
    were not kept, so they are made again.
  - **Server pattern:** numbered migrations run at server start and are recorded in
    `schema_migrations`, so anything they load reaches production with no manual step; a module
    is migration, repository, application service, controller, route module and a DI module,
    patterned on the Donor exemplar.
  - **Client:** `guessMaterial` is synchronous, called from about twelve places with a
    `MaterialKnowledge`; list matches arrive as part of that knowledge (fetched with TanStack
    Query when typing pauses), so the guesser stays synchronous and every caller benefits.
- **Proposed shape (to settle with Evan):** a trim script in the repo, run by hand to refresh,
  writes the trimmed files; the server loads a file into its tables at start only when the file
  changed; one table of entries (list, name, facts) and one of lookup keys (the shared
  `normalizeMaterialKey` of every name and synonym, indexed); an authenticated lookup route takes
  candidate keys and returns exact matches, the same for every lab; the credits go in Help and
  the README.
- **Decided (Evan, 2026-11-29): the server loads a list on start when its file changed, and the
  refresh runs itself.** Evan: "I'm not going to remember to run that trim script." A scheduled
  GitHub workflow (every three months, beside `checks.yml`) runs the trim script and, when a file
  changed, opens a "Refresh reference lists" pull request with the usual checks; merging it is the
  only step, and the server reloads that list on its next start. Never refreshing breaks nothing:
  an old copy only lacks entries added since.
- **Build order:** (1) trim script and files, (2) server tables, loading and lookup route,
  (3) browser lookup, refined guess and short-name guards with the benchmark green, (4) the
  scheduled refresh workflow. Evan checks each before its commit.
- **Step 1 as built (2026-11-29).** `scripts/trim-reference-lists.mjs` (plain Node, no packages)
  downloads the four sources and writes `server/reference-lists/{cellosaurus,chebi,hgnc,mgi}.tsv.gz`
  (5.3 MB in all) and `CREDITS.md`. Every file is a TSV whose first columns are id, name and
  synonyms (pipe-separated) and whose other columns are the entry's facts, so one loader reads
  all four: Cellosaurus keeps its accession (the RRID), species, sex, category and diseases;
  ChEBI its accession, mass and formula, three-star entries only, with English synonyms, INNs and
  brand names (not IUPAC names); HGNC and MGI protein-coding genes with their full name, aliases
  and previous symbols. Synonyms over 60 characters are dropped (ChEBI files systematic names as
  synonyms). Rows are sorted and only the versions a source publishes are recorded (Cellosaurus
  57.0, ChEBI 257), so an unchanged source gives byte-identical files (checked by running twice)
  and the scheduled refresh opens a pull request only on a real change. `CREDITS.md` is written
  by the script (ChEBI's terms require naming its release) and is in `.prettierignore` as
  generated output; the README's Reference data section points to it. 169,026 cell lines, 62,135
  chemicals, 19,299 human and 22,697 mouse genes.
  - **Found while checking:** rapamycin is filed as sirolimus (with rapamycin as a synonym), so a
    big-list match must never rename what was typed; and ChEBI has no shorthand such as "rapa".
- **Step 2 as built (2026-11-29, committed at Evan's request ahead of step 3, which gives the
  lookup route its caller).** Migration 039 makes `reference_list_files` (list, content hash, loaded at),
  `reference_entries` (list, id, name, facts as JSON; key list + id) and `reference_names` (key,
  list, entry id; the key leads the primary key, so a lookup is one index hit); public data, so
  no lab column. `ReferenceListLoadJob` runs after the server is listening (Railway's health
  check allows 30 s, and a first load takes about 21 s locally): it hashes each committed file and
  reloads a list only when the hash differs, in one transaction with batched inserts behind an
  advisory lock (two servers overlapping in a deploy take turns instead of colliding), so lookups
  keep the old list until the new one is in; a failure is logged and the server carries on. Keys
  are the shared `normalizeMaterialKey` of the name and every synonym. `POST
/api/reference-lists/lookup` (signed in; up to 50 keys, `referenceLookupRequestSchema` and
  `referenceLookupResponseSchema` in shared-schemas) returns exact matches, at most 500, through
  `ReferenceListApplicationService` and `ReferenceListController`, wired like Donor. In the dev
  database: 644,601 names, 137 MB with indexes (49 MB entries, 88 MB names); a six-key lookup
  takes 0.4 ms. The false-match risk is real: "cat" matches six entries (a cell line, two
  chemicals, catalase in human and mouse, Trpv6) and "pd1" matches protectin D1 and two other
  genes besides PDCD1, so step 3's guards matter. A parser unit test and an integration test
  (replace and find, and the real files loaded once then skipped); 748 server tests.
- **Step 3 as built (2026-11-30).** The Materials add bar asks the big lists 300 ms after typing
  pauses (`useReferenceMatches`, TanStack Query, cached 30 minutes, `ReferenceListService`), and
  only when the hand lists, memory and patterns left the name Unsorted; the matches join
  `MaterialKnowledge.referenceMatches`, so `guessMaterial` stays synchronous and refines the
  preview when they arrive (source `reference`). Guards (`referenceGuess.ts`, each pinned by a
  test): only the whole typed name is looked up, never a word inside it; a key under three
  characters is never asked; under five characters a match must be the entry's own name, not a
  nickname (PD1 is not protectin D1, JM is not Jurkat); a gene whose approved symbol is the name
  vetoes (cat, SET, MAX), while a gene's old nickname does not (THP1 is GLI2's, so THP-1 stays a
  cell line); two lists that disagree decide nothing; a cell line name must look like one (a
  digit, an inner capital or a hyphen, so Focus, Fern and Bear stay out, and rare plain-word lines
  such as Namalwa stay Unsorted for the scientist); a Cellosaurus match files a Cell line, a ChEBI
  match a Chemical; the name is never renamed, the reason saying "Rapamycin: in ChEBI as
  sirolimus". Genes decide no type in this phase (a bare gene name could be a protein, an antibody
  or a primer); they fill Target in phase C. Checked in the app headlessly: swainsonine, KG-1a and
  MOLM-14 now file from the lists; tunicamycin, SK-MEL-28 and Rapamycin keep their hand-list
  reasons; Focus and cat stay unrecognized. Help's Getting Started gains Reference Data (each
  list, what it covers, its version and license, and ChEBI's required credit line); the trim
  script also writes `REFERENCE_LIST_VERSIONS` into shared-schemas so Help never shows a stale
  release. MGI publishes nightly, so the refreshed copy here already differs (renamed gene names)
  and the quarterly refresh will nearly always carry MGI changes. Pasted lists keep the hand
  lists only until phase E. 995 client tests, the benchmark unchanged.
- **Step 4 as built (2026-11-30).** `.github/workflows/refresh-reference-lists.yml` runs at 06:00
  UTC on the 1st of January, April, July and October, and on demand from the Actions tab. It runs
  the trim script; when a file changed it runs format, lint, typecheck and tests (a pull request
  opened with the workflow's own token does not trigger `checks.yml`, so the job checks first and
  opens nothing if they fail, GitHub mailing the failure), then force-pushes the
  `refresh-reference-lists` branch and opens "Refresh reference lists" against the branch it ran
  on, or leaves an open one updated. No third-party actions: GitHub's checkout and setup-node and
  the `gh` command only. Repository setting changed with Evan's go-ahead: Actions may create pull
  requests, while the default workflow token stays read-only and only this workflow asks for
  write. **Scheduled runs only start once the workflow is on `main`,** which waits for the
  workbench merge (Evan, 2026-11-30: "I don't want to merge to main until we finish the workbench
  feature (mostly)"). While checking, the frozen mockup `docs/mockups/workbench-builder-study.html`
  failed the format check (the commit hook never formats HTML, so it had drifted); it joins
  `.prettierignore` rather than being rewritten, so `format:check` passes for the job and for the
  eventual pull request to `main`. **Phase B is done.**
- **Lookups move into the browser (2026-11-30, Evan's privacy rule above).** The trimmed files
  moved from `server/reference-lists` to `client/src/domains/workbench/assets/reference-lists`
  and ship with the app as hashed assets (Vercel serves them with a year-long immutable cache, so
  a file is fetched again only when its content changes). A module worker
  (`services/referenceLists.worker.ts`) downloads each list once per browser, unzips it
  (`DecompressionStream`, or plain text if a host already unzipped it), parses it
  (`referenceLists.ts`, the parser moved from the deleted server loader) and stores it in
  IndexedDB on disk, grouped into about 1,500 bundles per list (names by their first two key
  characters, entries in 256 hashed bundles) and written in one all-or-nothing transaction with
  strict durability, so a crash can never leave half a list; `navigator.storage.persist()` asks
  the browser to keep it. Lookups wait for the lists, then read a few bundles. The step 2 server
  pieces are deleted with Evan's go-ahead (migration 039 and its tables, the load job, repository,
  service, controller, route and wiring, the lookup schemas and the client's HTTP service), the
  dev and test databases dropped the tables, and the server and shared-schemas are back to their
  state before step 2; `REFERENCE_LIST_VERSIONS` stays in shared-schemas so Help does not pull
  the workbench into its bundle. Help says the lists are downloaded once and nothing typed is
  sent anywhere. Checked live in a real browser from empty storage: ready in about 6 s (download
  near-instant, parsing about 3 s, storing about 1 s; an earlier one-record-per-name layout took
  140 s and could be left half-stored), then swainsonine, Rapamycin, HeLa, KG-1a and DMSO fill as
  before, PMA and Focus stay as they were, and the network log shows no request carrying a typed
  name, only the worker script. The quarterly refresh workflow now stages the new folder.

### Phase C: fill in known facts

- A cell line gets its species, sex, disease, kind of line and RRID (the Cellosaurus accession is
  the RRID).
- A chemical or drug gets its molecular weight and synonyms.
- An antibody target, cytokine or recombinant protein gets its proper name and species.
- Dyes keep their laser and emission (already done).
- Every filled value is editable, and nothing already typed is overwritten.
- **Built (2026-11-30): cell lines and chemicals.** A Cell line gets Species, Sex, Disease,
  Tissue of origin and RRID from Cellosaurus; a chemical (any Chemicals & proteins type whose
  molecular weight is in g/mol, so not a recombinant protein in kDa) gets molecular weight,
  formula and CAS number from ChEBI. This works for names the hand lists know too (HeLa, Rapamycin,
  DMSO), so the add bar now asks the lists for every name. The facts ride on the guess as
  `listFacts` and are written last, into blank fields only, after the guess's own values, your
  remembered values and lot memory, so what you typed or corrected always wins. One entry must
  be clear: the entry whose own name was typed, else the only entry in that list (a nickname is
  fine once the type is settled: DMSO takes dimethyl sulfoxide's details; PMA, matching three
  ChEBI entries, takes none). The reason line adds "details from Cellosaurus" or "from ChEBI".
  The trim now keeps the common species name ("Human", the app's spelling, not "Homo sapiens"),
  the tissue a line was derived from (143,000 lines), sex as the app's Female, Male or Mixed, and
  ChEBI CAS numbers (18,106, spreadsheet-mangled values such as "3/7/4767" rejected); Cellosaurus
  category is dropped, no field using it. Checked in the app: HeLa fills Human, Female, Uterus,
  cervix, its disease and CVCL_0030; KG-1a fills from Cellosaurus; swainsonine and Rapamycin get
  weight and CAS. On restart the server reloaded only the three changed lists, HGNC skipped.
- **Genes fill nothing in this phase (decided by Claude, 2026-11-30).** A target such as CD279 is
  in both the human and the mouse list, so the list cannot say which species is meant, and the
  guesser already fills Target from what was typed. Revisit if a real gap shows.

### Phase D: a lab memory file, nothing on the server

- **Why the plan changed (2026-11-30).** D first meant saving corrections on the server so lab
  memory followed Evan between computers. Lab memory holds exactly the undisclosed drugs, targets
  and donors his most important rule keeps off the server, and a public gene name can be the
  secret, so no part of it can be sent. Evan chose a file he moves himself over end-to-end
  encrypted sync: he is likely the only user, the file is a small build, and it moves the way his
  protocol files already do. Encrypted sync stays the route if lab members ever need automatic
  sharing.
- **As built.** The file bar's Lab memory menu saves `lab-memory-<date>.json` (a download, so it
  works the same in Firefox) and loads one through the file picker. Loading merges: what the file
  knows is added, and where both computers know the same thing the file wins; donor fields
  combine by key. Help says the file holds private names in plain text, so it lives wherever the
  protocol files do.
- **One shape, one reader.** Lab memory's shape moved to shared-schemas (`labMemorySchemas.ts`);
  the client's types derive from it, and the browser copy and the file share
  `LAB_MEMORY_VERSION`. Protocol and lab memory files go through one `readWorkbenchFile` with the
  same checks and wording; `ProtocolFileError` became `WorkbenchFileError`. A file from another
  version is turned away, as protocols are.

### Phase E: pasted lists

- **As built (2026-12-01).** The splitter moved to `pastedMaterials.ts`. A header row is read by
  its column names (name, vendor, catalog #, lot, RRID, identifier, conjugate) in any order, never
  added as a material; any other header matching a field of the guessed type fills that field,
  and the rest (Qty, Price) are ignored. After a header, cells split on single tabs so a blank cell
  keeps its place; without one, columns read by position as before. A conjugate column joins the
  name, as if typed ("CD4" + BV421 → "CD4 BV421"), so two conjugates of one target stay apart.
  "N/A", "none" and dash cells are blank, and a link-only line joins the row above. Precise
  section headings (Cell lines, Organisms, Oligonucleotides, Recombinant DNA, Software, Deposited
  data) set the type when the guesser has none or lands in another group without a known name;
  catch-all headings (Chemicals, Antibodies) stay hints.
- **Lookups and review.** A paste stores its lines and the choices made per line; rows are worked
  out from them, so the big-list lookup fills rows in a moment later without undoing an edit. A
  repeat within the paste reads "Also earlier in this paste" and merges on add.
- **Same name is not the same material.** Repeats, "already listed" and lab memory recall all
  require that source, catalog #, RRID and clone don't disagree; lab memory never fills a
  placeholder, and only types Evan picked (not types learned from earlier protocols) override the
  guesser. Found when a whole key resources table merged seven distinct products by name.
- **Lot numbers** typed or pasted fill Lot; "10x" before Genomics, Chromium, Visium or Xenium is
  the brand, not a 10X strength.
- **Paste benchmark** (`fixtures/pasteBenchmark.json`): six blocks, including the whole PMC10983114
  key resources table Evan copied in Firefox (183 rows, types assigned by hand, sourcing from the
  table). 15 recorded misses, all recognition gaps for a later guesser pass (NucView substrate,
  β2m, i7 Multiplex kits, Amicon filter, FastImmune, Cell Ranger references, Addgene sources and
  three judgement calls).
- **Shared colors** in a group show as one folded line ("10 colors are on more than one
  material") opening to a table of color, count and names, with the panel advice said once.

### After: the readiness sweep

Evan builds real protocols start to finish; every snag is logged and fixed before the export.

## Open, asked when its phase comes

- **The lab's own inventory, settled as the long-term direction (Evan, 2026-11-29):** "the long
  haul is having the lab's inventory integrated into this to track those things (like donors and
  reagents and everything)." Not part of Phase B; it becomes its own piece of work after the
  guesser phases. W90 lists the lab's inventory first, but the guesser does not read it today.
- **Where the list files live, settled (Evan, 2026-11-29):** committed to the repo, trimmed (about
  5 MB), "so it's just there and rarely changes." A changed catalog # or similar is dealt with
  when it comes up; the lists' facts (species, molecular weight, gene names) should rarely change.
- **Antibody clones (C), decided and built (Evan, 2026-11-30):** a hand list, "but you need to be
  SURE of the clones list and mainly focus on big and important immunological markers."
  `antibodyClones.ts` holds 106 spellings (99 clones and seven datasheet alternates such as
  SJ25-C1, GL1, TC11-18H10) for the core human and mouse markers: lineage (CD3, CD4, CD8, CD19,
  CD20, CD14, CD16, CD56, CD45 and its isoforms, HLA-DR, B220, CD11b, CD11c, F4/80, Ly6G, Ly6C,
  Gr-1, NK1.1, CD49b, I-A/I-E, TCRβ, TCRγδ, TER-119, c-Kit, CD90.2, Sca-1), activation and
  checkpoints (CD25, CD27, CD28, CD38, CD44, CD62L, CD69, CD127, PD-1, CTLA-4, KLRG1, CD40, CD80,
  CD86, CD103), FoxP3, Ki-67, granzyme B, perforin and the main cytokines. Every entry was checked
  by four research agents against a manufacturer page they actually read (BD, Thermo
  Fisher/eBioscience, Bio X Cell, STEMCELL, Beckman Coulter), given only the clone names, and each
  matched an independent expectation; a light chain no datasheet states is left off (G043H7,
  A019D5, BL168, FGK45, N418 and the hamster IgGs). Left out, unconfirmed: 5.1H11, 259D and MF-14,
  sold only by BioLegend, whose site refuses automated reads (MF-14 also names an unrelated chicken
  myosin antibody). Cellosaurus's hybridomas were tried first and rejected: about 12 of 40 classic
  clones, and "IM7" there is an anti-calmodulin hybridoma, not the CD44 clone. A clone fills
  Target, Host species, Isotype and Reactivity, only when it agrees with what was typed: a typed
  species must match, and a typed target must share a family (CD3 matches CD3ε, B220 matches
  CD45R/B220; CD4 never matches CD45); otherwise nothing comes from the clone. A known clone on
  its own makes an antibody only when it is the whole name ("OKT3"), and the antibody's name keeps
  only a species that was typed. Clones are found in the text whole, longest first, so M1/70,
  53-6.7 and 236A/E7 survive the tokenizer. **Evan checked BioLegend by hand (2026-11-30):**
  5.1H11 (CD56, Mouse IgG1, κ), 259D (FOXP3, Mouse IgG1, κ) and MF-14 (mouse Foxp3, Rat IgG2b, κ)
  went in, and G043H7, A019D5, BL168 and FGK45 gained their κ; the hamster IgGs matched; N418
  keeps Bio X Cell's IgG2, BioLegend's "IgG" agreeing. 102 clones, 109 spellings.

# Workbench: A Well Holds a Specific One of a Material (+ MOI)

Build plan for readiness-sweep items 3 and 12 in `WORKBENCH_PLAN.md`. Item 3's look was mocked and agreed on
2026-12-07 (Armada mock `specific-one-of-a-material.html`); Evan asked for MOI (item 12) to be rolled into the
same build.

**On screen** a specific one is whatever its material's list is called: a donor, clone, lot, batch, animal, stock
or sample. **In code** it is an **instance** of the material. Not "lot": a donor has a lot number of its own
(the Lot / vial field, which vendor lot or freezing batch of that donor's cells), so the donor is the instance
and its lot is one of its fields; only on a reagent are the two the same thing. "Lot" in code keeps meaning a
real lot number. Donors become the instances of a primary-cell material; nothing in code says "donor"
afterwards. (Code name agreed with Evan 2026-12-07.)

**"Instance" never reaches the screen.** Every on-screen word comes from the material's own list name, singular
where it means one: "Add Clones", "which batch?", "+ New donor 'D2044'", "Needs Prep 2's titer in Materials". A
renamed list carries through ("Patients" gives "which patient?", "+ New patient").

## What it does

1. **Any material lists its specific ones.** Every Materials row gets the add button, named for its list. The person-icon
   "Add Donors" on biological rows only goes away. Default list names (the list header's pencil renames it):

   | Material type                                                 | List    |
   | ------------------------------------------------------------- | ------- |
   | Primary cells, body fluid, human tissue                       | Donors  |
   | Organism, animal tissue                                       | Animals |
   | Cell line                                                     | Clones  |
   | Microbial strain                                              | Stocks  |
   | Virus or vector, plasmid, 3D culture                          | Batches |
   | Nucleic acid or protein sample                                | Samples |
   | Everything else (reagents, antibodies, media, kits, supplies) | Lots    |

   A new list starts with the type's fields that differ from one to the next (Internal ID, Source ID, lot / vial, cells per vial for
   donors; expires and stock conc. for a reagent's lots; titer, made on, made by for batches); cell types keep the
   six count fields as today. A Lots list leaves out the Lot field, because each row's name is the lot.

2. **The well editor's material line gets a "which one" box** ("which donor?", "which lot?"). It offers the
   material's listed ones, or "+ New donor 'D2044'", which adds it under the material. The box shows when the
   line's text names one material; plain text ("Unstimulated") gets none.
3. **The plate shows which one.** Wells and color bands show its name; the hover reads
   "<material> · <which one>". Counts and math file it under its material, as donors are today.
4. **MOI.** A well amount can be an MOI ("MOI 5", written before the number like "1:10"). The math works out
   **virus vol./well = MOI × cells in that well ÷ titer**, then **Total needed**, with the titer read from the
   well's batch if it has one, else from the virus. Titer gets units (TU/mL, IU/mL, PFU/mL) instead of being a
   plain number. The cells come from the cells line in the same well; with two cell lines in a well the line
   picks its partner with the existing "to [cells]" picker. An MOI series (MOI 10, 5, 2.5…) stays out of the
   Dilutions card: each point gets its own vol./well.

## What is there today

- **Saved shape**: `material.donors` (label, shownFields, customFields, rows of name/values/units) and plate value
  links `{ materialId, donorId?, name }` (`protocolFileSchemas.ts:55-74,168-173`). Nothing in the schema limits
  donors to biological materials; the gates are `WorkbenchMaterialRow.tsx:279` and `donorTargetsOf`
  (`materialDonors.ts:47`), the fields are cell-only `DONOR_FIELDS` (`materialCatalog.ts:260`).
- **Links come from text.** `linkPlateNames` (`renameFollowing.ts:83`) rewrites every value's links from its text
  on each change (`mentionsFinder`, `namedTarget` in `plateLinks.ts`), and a donor is found by name across all
  materials, first match wins. Values on a line merge by text (`mergeSameValues`, `setWellsText`). So a picked
  one would be wiped on the next change, and two "Prep 1"s under different viruses would collapse into one.
- **By-name lookups** (need to read the link instead): `platedCells.ts:65`, `valueTable.ts:649`,
  `wellTooltip.ts:95`, `linkOwner` / `ownerNamed` (`plateLinks.ts:99-112`), `renameNamed`
  (`renameFollowing.ts:126`), `plateNameOffers.ts:47`, `knownNamesIn` (`wellValueSuggestions.ts:20`).
- **Lab memory keeps the same idea twice**: `lots` (a material's remembered lots, by material name, used by
  `switchLot` / `fillFromRememberedLot`) and `donors` (by Internal/Source ID across all materials, used by the
  donor list's "used before"). `donorFields` is one global list; `startingDonorFields` is keyed by group.
- **MOI pieces**: well amounts take any unit string (`sampleEntrySchema`); `cellCount` / `ratioPartner`
  (`cellRatios.ts:39-75`) find the cells in a well; `markerAmount.ts:88` and `flowCytometryNames.ts:271-306` are
  the vol./well-from-a-stock template; `cellCalculations.ts:189` is the Total-needed template; Titer is
  `numberField('Titer per mL', '', LOT_SCOPED)` (`materialCatalog.ts:392`), unitless; `IU/mL` sits in the unit
  registry without a factor (`unitRegistry.ts:88`); dilution runs take every step series (`dilutionRuns.ts:40`).

## Build steps

Each step lands green on its own (tests, typecheck, lint), committed separately.

### Step 1: donors become instances (file v20, lab memory v5; nothing changes on screen) — built 2026-12-07

- Schema: `material.donors` → `material.instances`, link `donorId` → `instanceId`; `ExperimentDonors` /
  `ExperimentDonor` → `MaterialInstances` / `MaterialInstance`. The field scope `lot` (fields that differ from
  one instance to the next) became `instance`, so the scope list reads material / instance / run (`LOT_SCOPED` →
  `INSTANCE_SCOPED`). `PROTOCOL_FILE_VERSION` 20.
- Lab memory: `donors` / `donorFields` / `startingDonorFields` → `instances` / `instanceFields` /
  `startingInstanceFields` (`KnownDonor` → `KnownInstance`), the `lot` scope → `instance`. `LAB_MEMORY_VERSION`
  5; the browser copy upgrades through `withInstanceNames` in `materialMemoryStore.ts`, run first so the older
  upgrade steps read the new names. Store tests now feed those older steps the real old keys.
- Code: `materialDonors.ts` → `materialInstances.ts`, `WorkbenchMaterialDonorTable` →
  `WorkbenchMaterialInstanceTable`, every identifier for the list or one of its entries renamed (renamed with the
  TypeScript parser, so on-screen text and test data stayed). Kept on purpose: on-screen text (step 2 rewords
  it), `DONORS_LABEL` (the on-screen word "Donors"), the old saved keys in `OLD_INSTANCE_KEYS`, and
  `SINGLE_DONOR_ID_FIELDS` / `withSplitDonorIds`, which upgrade the old "Donor ID" field.
- **Moved to step 2:** folding lab memory's `lots` (a material's own remembered lot values, by material name) and
  `instances` (by ID across every material) into one record, and with it `materialLots.ts` joining
  `materialInstances.ts`. The two recall differently, so merging them changes what "Used before" offers, which is
  step 2's change; step 1 stays a rename.
- Evan's four protocols converted with `%TEMP%/instances/convert.cjs` (v19 copies in `Old versions/Version 19`);
  no lab memory file had been exported. Their 900 calculation answers came out identical: the last commit's code
  on the originals against the new code on the converted files. 1073 client tests.

### Step 2: any material lists its instances — built 2026-12-07

- `instanceLists.ts`: `instanceListOf(item)` gives each type its list name (the table above; Tissue is Donors
  unless its Species says another animal) and its fields: the type's instance-scoped fields, plus each kind's
  starting fields of other scopes (a clone's Passage); cell types leave out Lot, Expires and Stock conc. and add
  Lot / vial, Cells per vial and the six counts; a Lots list leaves out Lot. Starting columns per kind: Donors
  as before (Internal ID, Source ID, Source, Lot / vial, Cells per vial, counts), Animals (Animal or cohort ID,
  Internal / Source ID, Collected), Clones (Passage, Authentication date, Mycoplasma test date), Stocks (Stock
  ID, OD at use), Batches (Titer per mL, Source line or donor, Made on, Made by), Samples (Stock conc.,
  A260/280, RIN, Made on), Lots (Stock conc., Activity, Expires), each kept to the fields the type has.
  `canListInstances` leaves Equipment and Software without a list (their group names are now
  `EQUIPMENT_GROUP` / `SOFTWARE_GROUP` in the catalog, also used by Values routing).
- Materials row: the list-plus button on every row that can have a list ("Add Clones", "Add Lots"); "Move to…"
  and the From your plate section offer every such material ("Anti-CD3 · Lots"); wording: "Move it under a
  material, into its list", "Move … to a kit or a material's list", "Add it to a material's list, under that
  material", "Add them all to a list", "Add to <list>: a name, or one you used before".
- Kit parts (2026-12-13): a part's list shows under the part, and "Move to…" offers it. A part with rows in its list no
  longer shows the kit's lot.
- List rows got the app's controls for the field kinds lists now carry: a unit picker for per-item units
  (Stock conc. showed "\*"), the date picker with the past-date warning (Expires, Made on), the choice dropdown
  (Sex). The past-date check is the shared `daysUntil` (`isExpiredValue` in the catalog), replacing a private
  copy in the material cell.
- Lab memory v6: `instances` is one list per material name, `{ name, values, units }`, holding both a
  material's own lot (from its row, named by its lot or ID) and its list's rows (a Lots row named by its lot is
  kept with that lot); entries are the same when a lot or ID matches. "Used before" offers only that
  material's entries. `instanceFields` and `startingInstanceFields` are kept per type (`group|type`); loading a
  lab memory file still merges list fields by key, the file's wording winning. Column pins pass their current
  pins from the caller. `materialLots.ts` folded into `materialInstances.ts`; the browser-copy upgrade chain
  moved to `labMemoryUpgrade.ts`, typed against the old shape (old donor pins and fields go to Primary cells).
- Cell math: "vials to thaw" for an instance with Cells per vial, or one on a Donors list; a clone without Cells
  per vial takes the stock path.
- Checks: 1083 client tests (new: list names and fields per type, a reagent's row lot offered in its Lots list,
  the thaw rule, the v5 fixture upgrading to exactly the v6 one); Evan's four protocols give identical answers
  before and after (900); his two donor lists keep every column; headless check of a new Lots list.

### Step 3: the "which one" box — built 2026-12-08

- **The link sticks.** `keptLinked` still rebuilds a value's links from its text, but when the text names
  several same-named instances, the one the value was already linked to wins (`keepingPinnedInstances`).
  A value pinned to one instance is keyed by it (`lineValueKey` in shared-schemas: text plus that instance),
  so two "Prep 1"s on one line stay two and lines holding them aren't merged as twins.
- **Writer**: `setWellsInstance(card, keys, lineId, link)` finds the line's value for that instance or makes one
  (text = its name, the link pinned) and points the wells at it. A new name is first added under the material
  (`startInstances` with the type's starting fields from lab memory, then `addInstance`).
- **Editor**: a line whose wells all hold one material (that material, or any of its instances) gets box 2, the
  shared `WorkbenchMaterialPick`: "which donor?" (the list's name made singular, `oneOfList`, so a renamed list
  carries through), the listed ones with their ID beneath, "New donor…" (what was typed in the search carries
  into the new-name box, Enter adds it) and "No donor" (back to the material alone). Box 2 stays a list even when
  nothing is listed yet (`shouldTypeWhenEmpty={false}`); different ones across the selected wells read "Mixed".
  Box 1 shows the material. The well editor is 520 px wide (`WIDE_POPOUT_PANEL`) so both boxes fit inline, as in
  the mock; the other popouts stay 420 px.
- **Typing never renames a specific one from the well editor.** Box 1 on such a line changes what the wells hold;
  the edit session's rename-by-typing (`followWellEdit`) and its "Rename everywhere" prompt skip lines that held
  a specific one. Renaming one happens in its Materials list or the plate legend, as before.
- **Read by link**: `namedTarget` already read a value's own links; the Values card now files plate amounts and
  counts through their painted value's link (`findInstance` by name only when there is none), and the hover finds
  its "<material> · ID … · Lot …" line by the well's instance link (`instanceSummaries` keyed by instance id).
- **Calculation names**: a specific one is named by itself ("D2044 cells/well") unless another material has one
  of the same name, then its material leads ("Monocytes Donor 1") — `instanceSubjectNames`, used by cell counts
  and plated cells, so two same-named donors no longer merge into one subject.
- Checks: 1087 client tests (new: a picked one keeps its link beside a same-named one, two values on one line;
  typing over it in the well editor never renames it — both fail without their fix; calculation names; list
  singulars); headless browser on Evan's CPI titration file: box 2 on the donor and stimulant lines, picking
  D6303 and adding D9999 from the well editor (D9999 then listed under PBMC in Materials).

### Step 4: MOI — built 2026-12-08

- **Unit**: `MOI_NOTATION` ("MOI") is a well amount notation beside 1:N and N:N, unitless to the math, shown
  before its number ("MOI 5") on the plate, in the hover and in Values; the well editor's amount box keeps the
  number then its unit picker ("5 [MOI]"), since a prefix would print MOI twice. The `MOI` term names plate amounts
  "Lenti-GFP MOI" (`amountTerm`).
- **Titer**: the Virus or vector field reads "Titer" with units TU/mL (default), IU/mL, PFU/mL (key still
  `titer-per-ml`, `TITER_FIELD`); the registry gained TU/mL and PFU/mL and gave IU/mL its factor (counts per mL,
  like cells/mL, which also lets a cytokine stock in IU/mL be worked out in dilutions). The `TITER` term lets the
  math find the virus's titer by kind.
- **Generator** `moiCalculationNames` (`materials/moiCalculations.ts`, after the cell math): every well whose line
  holds an MOI (typed or a series point) is grouped by its virus or batch (the link, so a picked batch counts as
  itself), its MOI and the cells in that well (the line's partner: its "for [cells]" pick, else the one cells line
  in the well, `countedLinesAt` / `ratioPartner`). Each group gives "<virus> vol./well" = MOI × cells ÷ titer
  (" at MOI 5" added when a virus has several groups), and the virus gives "<virus> total needed" = vol./well ×
  wells, × (1 + Extra) when Extra is set; worked out under the heading "MOI". A batch's own titer becomes the input
  "<batch> titer" and wins over the virus's.
- **Gaps**: "Needs Lenti-GFP's titer in Materials", "Needs cells in these wells" (tubes for tubes), "Pick the
  cells this MOI is for" when a well has several cell lines and none is picked.
- **Cells picker**: the "to [cells]" line under an N:N ratio now also shows under an MOI, reading "for [cells] =
  4.00E+4 cells".
- **Dilutions**: an MOI series is not a dilution (`isDilution`), placed or not.
- Checks: 1093 client tests (new: MOI math with Extra, a batch's titer first, the three gaps and a picked cells
  line, an MOI series' volumes per point kept out of Dilutions, MOI display and plate naming, the MOI cells row);
  headless browser on a copy of Evan's CPI titration file with Lenti-GFP (titer 2e8) at MOI 5 on six D2044 wells:
  Calculations shows Vol./well 1 µL and Total needed 6 µL, and the well editor shows the virus line with "which
  batch?", "5 MOI" and "for Auto: D2044 = 4.00E+4 cells".

### Review of steps 3 and 4 (2026-12-08)

A code review of the uncommitted steps found, and these were fixed before committing:

- The hover's details went stale: `instanceSummaries` returned a Map, which `useWorkbenchData` compares as JSON
  ("{}" every time). It is a plain record now.
- Two same-named batches (Lenti-GFP's and Lenti-mCherry's "Prep 1") collided in plate counts and amount names.
  A pick whose name another material shares now writes "Lenti-GFP Prep 1" into the wells (the same form as the
  calculation names, `materialInstanceName`), and `namedTarget` reads that form.
- A pinned batch that was removed moved silently to another material's same-named batch; its links now drop
  instead (`keepingPinnedInstances` treats a gone pin like a kept one).
- Typing a name into wells could join a value pinned to some other material's batch; `setWellsText` now reuses
  only values not pinned to one.
- Box 1 on a row holding a specific one: leaving it untouched no longer rewrites the wells through the Greek-letter
  conversion, and its suggestions are hidden (box 2 does the picking).
- MOI series left every `dilutionRuns` reader; `dilutionRuns` keeps them again and `isDilutionRun` leaves them out
  only of the Dilutions card, the dilution prep, diluent totals and the Calculations prep warnings (the well
  editor's existing series and the Values series cells keep them; run tags still count every run).
- Wells at one MOI without cells (none, or several unpicked) now group as one, so the total never counts a group
  twice.
- `oneOfList` handles Series, Species, Viruses and Mice.
- The batch titer's unit goes through `fieldUnit`, and the field's default unit and label come from the `TITER`
  term (`TITER_DEFINITION`).
- Kept on purpose: IU/mL as units per mL. None of Evan's files use IU/mL; for a virus it means infectious units,
  and a cytokine stock in IU/mL now works out in dilutions. A well amount in IU/mL is now named "… final conc."
  like other concentrations.

### Step 5: check

- Unit tests per step (the file round trip, link stickiness with same-named instances, the second box writer, MOI math
  with and without a batch titer, missing titer / cells).
- Headless browser pass on a protocol with a virus, a cell line with clones and an antibody with lots; then Evan
  in Firefox.

## Not in this build

- The export printing which one per well (the export gets its fresh design later).
- Item 1 (a new plate map starting blank).

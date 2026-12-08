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

### Step 3: the "which one" box

- **The link sticks.** A value's instance link stays as long as its text still names that instance:
  `keptLinked` keeps an existing instance link before re-reading the text, so a same-named instance under another
  material never steals it. A value linked to an instance is keyed by it, not by its text, so two "Prep 1"s on
  one line stay two.
- **Writer**: `setWellsInstance(draft, keys, lineId, material, instance)` finds or makes the value for that
  instance (text = its name, link = material + instance); a new name first adds it under the material (fields
  left to fill in).
- **Editor**: `WorkbenchWellLineRow` gets the second box beside "What is in these wells" (shared Select with
  search: listed instances, then "+ New <one> '<typed>'"); the material box shows the linked material's name.
  Mixed instances across the selected wells show as mixed, like other mixed fields.
- **By-name lookups read the link** (list above). Calculation names keep today's "<donor> cells/well" naming and
  add the material only when two instances share a name ("Lenti-GFP Prep 1 vol./well").
- **Hover**: "<material> · <which one>" from the link (replaces the name-matched donor summary row).

### Step 4: MOI

- **Unit**: `MOI` joins the well amount notations (`valueUnits.ts`), shown before the number (`displayValue`,
  `WorkbenchValueAmountField`, the tooltip's `splitAmount`). An MOI term names plate amounts "Lenti-GFP MOI" and
  "… MOI in <treatment>" (`amountTerm` in `plateMapNames.ts`).
- **Titer**: the field reads "Titer" with units TU/mL (default), IU/mL, PFU/mL; the registry gets TU/mL and PFU/mL
  and gives IU/mL its factor (count per mL, like cells/mL). The saved field key stays `titer-per-ml`. A Titer term
  lets the math find it on the batch first, then the material (`findTerm` owners `[instanceId, materialId]`).
- **Generator** (`boardNames.ts`, after cells): for each MOI amount on a well, the cells in that well
  (`ratioPartner` / `cellCount`), the virus or its batch (the link), and the titer give "<virus> vol./well" =
  MOI × cells/well ÷ titer, grouped like other plate amounts ("in <treatment>" when wells differ), and
  "<virus> Total needed" = vol./well × wells × (1 + Extra). Worked out in Calculations, needs shown in Values.
- **Gaps** in the house wording: "Needs Prep 2's titer in Materials", "Needs cells in these wells", "Pick the
  cells this MOI is for".
- MOI series skip `dilutionRuns`.

### Step 5: check

- Unit tests per step (the file round trip, link stickiness with same-named instances, the second box writer, MOI math
  with and without a batch titer, missing titer / cells).
- Headless browser pass on a protocol with a virus, a cell line with clones and an antibody with lots; then Evan
  in Firefox.

## Not in this build

- The export printing which one per well (the export gets its fresh design later).
- Item 1 (a new plate map starting blank).

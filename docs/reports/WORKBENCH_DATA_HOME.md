# Workbench: Where the Data Lives

Design for moving the workbench's saved data out of cards and into the protocol, so a card only
shows and edits it. Started 2026-11-24 with Evan. Built: steps 0 to 7 (6 as 6a and 6b). Step 7 (painted
wells point at their material) added 2026-11-25, built 2026-11-26.

## Why

Evan: "I don't want to delete a card and suddenly the data is gone because the data is stored
somewhere and just lives there once I type it in or change it." The goal is a strong foundation
that keeps data safe and easy to use throughout an experiment.

**Judgment (2026-11-24).** The math side is sound: every number exists once, and the shared pool
(`collectBoardNames` → `calculateBoard`) is rebuilt from scratch on every change, so answers cannot
go stale or disagree between cards. Two weaknesses:

1. **Data lives inside cards.** Removing a card removes everything saved in it (`removeCard` in
   `utils/cards/linkedPlateMaps.ts`). The warning reads "Remove the Materials card from this page?"
   and undo is the only safety net. It is also why editing from another card needs an "address
   book" (which card holds this number): Values has one (`writeCellValue` in `valueFill.ts`),
   Dilutions another that only knows Values and Materials (`valueSourceOf` in `valueEdits.ts`).
2. **Formulas and steps point at a number by its name text.** Renames rewrite every formula and
   step (`nameRenames.ts`, run on every change by `reconcile` in `workbenchStore.ts`), two things
   with one name collide silently (`takenNameIds`), and much of file versions 5 to 8 was keeping
   old names pointing at the right thing.

**Decided 2026-11-24: fix both.** Data moves out of cards into the protocol; formulas and steps
point at the number itself, the name being only its label. One shared address book alone was
considered and rejected: it fixes editing from any card, but data would still go with its card.

**Not changing:** the app's own math (cells, dilutions, recipes, flow) finds numbers by their words
(`findTerm`); that is the vocabulary feature, on purpose. A painted well name finding its material
by matching text (`materialSampleCounts`) was listed here too, until Evan's rename in step 4
showed its cost; it is now step 7.

## What a protocol saves today (v8)

From `packages/shared-schemas/src/workbench/protocolFileSchemas.ts`.

**Already outside cards, no change:** pages and steps; title, descriptor, purpose, run number and
dates; lot memory, kept-both, ignored suggestions, the protocol's fluors, default diluent.

**Already a view, no change:** Dilutions, Procedure and Flow diagram cards save nothing of their
own; a linked plate copy (`linkedPlateMap`) is a second window onto another card's plates.

**Already linked by id:** Values rows → material, Values material-number items → material field,
recipe entries → ingredient, Flow markers → antibody and detector, stains → markers, plate stain
painting → stain, linked plate copy → plate card.

**Saved inside a card, goes with it today:**

| Card         | Data                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Materials    | every material (fields, units, custom fields, labels, set aside, recipe, donors); custom groups                                                                                                                    |
| Values       | loose values, material and mix rows, Assay setup title                                                                                                                                                             |
| Calculations | formulas (name, formula, unit)                                                                                                                                                                                     |
| Plate map    | plates and other labware, its tab name, lines and their values, what's painted where, amounts, series and prep, typed counts, amount names, stain painting, stained-in moves (kept only when a linked copy exists) |
| Flow panel   | cytometer, markers, stains; removing it leaves the plate's stain painting pointing at missing stains                                                                                                               |

**Card's own, stays with the card:** position, size, folded, expanded height, title, open tab,
side shown, replicates shown as one; Materials folded groups and set-aside open.

**Not built: Table, Sketch and Text note.** Their saved shapes, card types, icons and some table
math exist, but no panel draws them (`CARD_PANELS` in `cardPanels.ts`) and the card rail hides any
type without one, so nothing can make one and neither protocol has one. Removed in step 2
(decision 7).

## Decisions

1. **Decided 2026-11-24: one materials list per protocol; every Materials card shows all of it**
   (two windows onto one list). A filtered card (e.g. only Antibodies on the flow page) is wanted
   later and can be added on top without changing how anything is saved. Values and Calculations
   follow the same rule: one list each, every card of that kind shows all of it.
2. **Decided 2026-11-24: closing a card closes a window; data changes happen inside it.** Evan:
   "you close a card, but really the information is there it's just kind of like closing a
   window. you have the option to remove a plate/clear it, but you also have the option to add
   new plates."
   - Closing a card loses nothing, so it needs no "Remove this card?" warning.
   - Removing a plate, clearing it, removing a material or a value is the real delete, kept with
     its warning and undo; adding a plate inside a card adds it to the protocol.
   - Plate maps and Flow panels can each be several in one protocol, so each card shows one; the
     plate card and the linked copy become one kind of card. One no card shows is offered when
     adding that kind of card, under "Not shown" (decision 8), beside starting a new one.
   - A plate shown in two windows is one plate: removing it in one removes it from both.
3. **Decided 2026-11-24: one rule everywhere, no exceptions.** Sketch drawings and text notes
   follow it too when they are built: closing the card closes the window, the drawing or note waits
   on the card rail under "Not shown" (decision 8), and it can be deleted for good there.
4. **Decided 2026-11-24: formulas and steps point at the number; a missing one waits by name.**
   You still type names; the app keeps which number was meant, so a rename needs no rewriting. A
   name that doesn't exist yet waits and connects when it appears (as "Add as a value" works
   today). When the number a formula uses is deleted, the formula shows it missing ("PBMC
   vol./well was removed") and goes back to waiting by name, so a new value with exactly that name
   connects automatically. It can never swap one live number for another.
5. **Decided 2026-11-24: a page is a chapter, not a window.** Removing a page deletes its steps
   (warning and undo as today) but only closes its cards: their data stays. Today `removePage`
   (`WorkbenchPageBar.tsx`) drops every card on the page with its data and skips `removeCard`'s
   plate hand-over, so a linked copy on another page is left pointing at a removed plate card; the
   redesign removes that bug by its nature.
6. **Decided 2026-11-24: one version of the file, no upgrade code.** Evan: "I'd really like to not
   have 'new' and 'legacy' versions of things... just the versions that will be the thing." He
   only cares about two protocols in `Documents/Professional/Workbench` (the recall assay and the
   PBMC stimulation assay), and only that their information carries into the new shape; new
   protocols are easy to make.
   - The app opens only the current file shape. Any other version gets "This protocol was saved by
     a different version of the workbench and can't be opened." The `version` field stays as that
     guard ("different", since a laptop on older code can meet a newer file).
   - Evan's files are converted once per format change by a throwaway script kept outside the repo
     (`%TEMP%/data-home`), never committed. The originals before each conversion go to the
     `Old versions` subfolder beside them, under their own names; from step 2a on, each in its own
     `Old versions/Version <N>` folder so no copy overwrites another.
   - Existing upgrade code is deleted in step 0.
7. **Decided 2026-11-24: the hidden Table, Sketch and Text note placeholders are removed in step 2.** Evan: "we can discuss their purpose and if they're needed later." When one is wanted it is
   designed fresh for the protocol's data homes (decision 3 covers how closing works).
8. **Decided 2026-11-24: sets no card shows are listed under "Not shown" on the card rail.** In
   the Plate map's "Start from" menu they get their own section after the page headings
   (picked over a tag on each item, from a mock). "Not on any page", "Closed", "Put away" and
   "Hidden" were offered; Evan: "not shown is definitely closer". Picking one shows it in a card
   on the current page. Built in 2b for plate maps, so a closed plate card's plates can always
   be brought back; delete for good stays in step 3.

## Follows from the decisions (stated, not asked)

- **Converting Evan's files:** two Materials cards' lists join into the one list (first card's
  first), and the same for Values and Calculations; a name used twice is flagged as today.
- **Every Calculations card shows the same list**, worked-out groups included (today only the
  first Calculations card shows them, `showsWorkedOut`).
- **Removing** a whole plate map or Flow panel sits on the card (the last tab's ×, the Flow card's
  trash), and beside it on the card rail when no card shows it. A card's close button only closes.

## Open, asked when its step comes

- **A jump with no window.** Answered in step 3: it opens a card for that data on this page.

## Build plan (drafted 2026-11-24, reviewed against AGENTS.md and the audit standards)

Eight steps (0 to 7; 7 added 2026-11-25), each built, checked and committed on its own, each leaving the app fully
working.

**Every step's check:**

- Typecheck, lint and client tests green.
- Evan's two protocols give the same 122 answers before and after, listed and sorted by name so
  changed ids never show as differences (`%TEMP%/data-home/answers.tmp.test.ts`, copied into
  `utils/protocolFile/` only to run and removed after; the baseline is
  `%TEMP%/data-home/baseline.txt`; the files are never copied into the repo). Nothing in the math changes in any
  step, so a different answer is a bug in the step.
- **A step that changes the file shape** changes the schema in place, bumps
  `PROTOCOL_FILE_VERSION`, and updates the one sample, `everyCard.json`. Evan's files are
  converted by that step's throwaway script: "before" answers come from the old app on the old
  files, "after" from the new app on the converted files.
- Evan checks it in the app before the commit.

### Step 0: one version only (built 2026-11-24)

- **Converted:** the two protocols (versions 4 and 7) were saved at today's version 8, originals
  first copied to `Workbench/Old versions`; the three math samples (cells, cytotox, elisa) were
  saved at version 8 as `cells.json`, `cytotox.json` and `elisa.json`, so their expected-answer
  check (`boardNames.test.ts`) stays. `everyCard.v8.json` became `everyCard.json`, and
  `labMemory.v1.json` became `labMemory.json`.
- **Deleted:** `legacyProtocolSchemas.ts` and the seven upgrade files beside it, with their
  exports; `protocolIds.ts` and `fixtures/sampleEdits.ts`, used only by them; the 26 `.default(…)`
  fill-ins in `protocolFileSchemas.ts`; the open-time fix-ups (`movedPrepValues`,
  `movedMarkerDilutions`, `termUpgrade`, `wellVolumeInAssaySetup`) with their tests;
  `followOldNames`; `formerName` on two generated names; lab memory's version-0 key upgrade
  (`upgradeLabMemory`, the store's `migrate`, `labMemory.saved.json`); the samples for versions 4
  to 7 and the mockup and legacy samples; the version-chain tests. `applyReferenceRenames` folded
  into `applyRenames`, its one caller.
- **Opening** parses `protocolFileSchema` directly; the plate tidy-up (`normalizePlateMap`) still
  runs on open, since it is not old-version code (the app runs it after every plate edit).
- **Kept on purpose:** `formerly` on the word list. It is not old-file code: typing reads it
  (`isSpellingOf`, `isAssaySetting`), so "PBMC Count 1e6" still files into Total cell conc. The
  lab memory `merge` (fills fields added to lab memory later) stays too.
- **Lab memory:** Zustand writes migrated memory back, so a browser that opened the app since
  2026-11-22 already holds today's keys. The laptop should open the app once before pulling this.
- **Checked:** typecheck and lint clean; 841 client tests (900 before, the version-chain tests
  gone); the two protocols' 122 answers identical before and after.

### Step 1: every number gets an id that never changes (built 2026-11-24, no file change)

- **Shown first by tests** (`workbenchStore.test.ts`, "renaming a donor"): renaming a donor left
  a formula using its cell math on the old name ("Donor 1 total needed \* 2" stayed), and threw
  away the name given to its amount on the plate. Both fail before this step and pass after.
- **Cell math:** `cellPartId` keys on the donor's or material's id (`cells:<id>:<part>`), through
  one `cellSubjectId` shared with `countId`.
- **Plate amounts:** keyed `a:<line>:<container>:<painted value id>`, plus `:<color value id>` for
  a color variant. Shared-schemas owns the format: `amountLinePrefix` builds the lead for
  `plateMapNames.ts`, `wellEdits.ts` and `mergeLineInto`; `moveValueKeys` renames a merged value's
  id wherever it sits in a key; `moveAmountNames` moves names by value id. Within a line, values
  whose text matches (case and spacing aside) are always merged, so the groups are today's; the
  only difference is "Donor 1" and "Donor-1" on one line, which today shared an amount and now
  get one each. Test: a merged value's amount names follow the value kept.
- **No file change after all:** neither protocol nor any sample had custom amount names.
- **Checked by name, by design, not changed here:** the diluent total's id
  (`diluentNeedId`) is built from the diluent's name because the chosen diluent is saved as a
  name (a series' `prep.diluent`, the protocol's `diluent`): that is a saved name reference, added
  to step 4. A cocktail's id is its staining word plus its markers' and extras' ids: a different
  mix is a different cocktail; retyping the staining word gives it a new id (known, left).
- **Checked:** typecheck and lint clean; 844 client tests; the 122 answers identical.

### Step 2: data moves out of the cards (file change)

The protocol gains one home per kind of data; a card keeps only its window settings.

- **One each:** `protocol.materials` (`items`, `customGroups`), `protocol.values` (`items`,
  `rows`, `assaySetupTitle`), `protocol.calculations` (`items`; `materialSections` was dropped in v22).
- **Lists:** `protocol.plateMaps` (`PlateMap`: `id` and today's plate content) and
  `protocol.flowCytometryPanels` (`FlowCytometryPanel`: `id`, `cytometer`, `markers`, `stains`).
  Their cards, `PlateMapCard` and `FlowCytometryPanelCard`, keep only window settings and gain
  `shows: <id>`, the word the linked copy already uses.
- **Ids carry over:** a plate map and a Flow panel keep their old card's id, so every board id
  built from it (`<plateMapId>:<key>`) is unchanged and the pool comes out identical.
- **Delete:** `linkedPlateMap` (schema, `WorkbenchLinkedPlateMapPanel`,
  `WorkbenchLinkedPlateMapCardControls`), `removeCard`'s hand-over and `removalMessage`'s plate
  wording (`linkedPlateMaps.ts`), and every helper that only found the card holding the data.
- **Conversion** of Evan's files by the step's throwaway script, joining lists as stated above.
- **Readers** move from the card to the protocol and read the home directly
  (`protocol.materials.items`), with no accessor wrapper; the slice hooks (`useProtocolWith`,
  `useCardsOf` in `useWorkbenchSlice.ts`) change to match. About 19 files read materials, 10
  values, 5 calculations, 28 plates, 6 Flow panels.
- **Size:** mechanical but the biggest step. It lands as 2a (materials, values, calculations), 2b
  (plate maps), 2c (Flow panels) if one diff is too big to check well, each its own file version.
- Tests: `everyCard.json` in the new shape holds the same facts; a plate map shown by two cards is
  one plate map; closing either keeps it.

**2a built 2026-11-24 (file version 9):**

- `protocol.materials` (`ProtocolMaterials`: items, custom groups), `protocol.values`
  (`ProtocolValues`: items, rows, Assay setup title; `ValueItem` and `ValueRow` derive from it)
  and `protocol.calculations` (`ProtocolCalculations`: items, material sections). Materials cards
  keep folded groups and set-aside open; Values and Calculations cards keep nothing of their own.
- Table, Sketch and Text note removed from the schema, card types, icons, rail and math
  (decision 7). The elisa sample's table was unnamed, so it never fed the math.
- Every edit function lost its card id (`valueEdits`, `valueFill`, `calculationEdits`,
  `commitReviewRows`); the Values and Calculations panels lost their unused `card` prop.
- Every window shows the same thing: the "first card only" checks went (worked-out groups,
  "From your steps", "From your plate", Assay setup's needed rows, and Values' rows for
  materials with no row elsewhere).
- Board names are gathered in a fixed order (materials, values, calculations, plate maps)
  instead of card order; "go to where this is set" still jumps to the first card of that kind
  (`firstCardIdOf`, now shared by four callers).
- Duplicates folded while here: three private copies of the materials list (`allMaterials`,
  `boardMaterials`, the Flow panel's own `listedMaterials`), boardNames' own row-name lookup
  (now `valueRowName`), stepReadings' own find-or-create row (now `materialRowId`), and
  "unfold the group" (now `unfoldGroup`, used by `ensureMaterial` and `commitReviewRows`).
- Converted by `%TEMP%/data-home/convert-v9.mjs`: Evan's two protocols (v8 copies in
  `Old versions/Version 8`) and the four samples.
- Checked: typecheck clean; the two protocols' 122 answers identical; the every-card sample
  holds every fact; the math samples give their expected answers.

**2b built 2026-11-24 (file version 10):**

- `protocol.plateMaps` (`PlateMap`: id, title, plates, other labware and its tab name, lines,
  samples, series, counts, amount names, stain, stained-in). A plate card (`PlateMapCard`) is a
  window: frame, `shows`, side, open tab, replicates shown as one, and no title of its own; its
  header shows and renames the plate map's title. Cards share `cardFrame`; the others add a
  title (`cardBase`).
- The linked copy is gone: every plate card is what it was. `linkedPlateMap`,
  `WorkbenchLinkedPlateMapPanel`, `WorkbenchLinkedPlateMapCardControls`, `shownPlate`,
  `linkedPlateMapsOf` and `removeCard`'s hand-over went; `linkedPlateMaps.ts` became
  `cardRemoval.ts` (the removal message only; removing a card is one line in the shell).
- `ShownPlateMap` (`utils/plateMap/shownPlateMap.ts`) is a plate map with its card's side, tab
  and replicates; `WorkbenchPlateMapCardPanel` builds it and hands it to `WorkbenchPlateMapPanel`.
  Plate data edits go through `useUpdatePlateMap(plateMapId)`, window edits through the card.
- `utils/cards/createCard.ts` gained `cardsShowing`, `cardIdShowing` (plate numbers' "go to"
  targets) and `showPlateMap`; `createCard` covers only titled cards. `newPlateMap()` starts a
  new one. Changing a single plate's format resizes every card showing it; duplicating a tab
  is one edit that also opens it; duplicating as a new card copies only the plate data.
- The card rail's "Start from" lists plate maps by the pages their cards are on and, under
  "Not shown", those no card shows (decision 8). Each card's chip names the other cards showing
  the same plate map ("also on Page 2 +1").
- Titles: empty means "named for its labware"; the old automatic "Vessel map" and "Plate map"
  were converted to empty, so `AUTOMATIC_TITLES` is gone.
- Fixed while here: the Calculations panel asked for the wrong cards since 2a, so the
  "Materials" settings button on worked-out groups was missing; a linked copy's "duplicate as
  tab" moved the original card's tab, not its own.
- Converted by `%TEMP%/data-home/convert-v10.mjs` (v9 copies in `Old versions/Version 9`).
- **Rail polish after 2b (Evan 2026-11-24, from an interactive mock):** the Plate map menu drops
  "Start from" ("Empty plate map" is clear on its own) and is drawn like the rail (one
  `WorkbenchCardRailItem` for both; section names in the rail's heading style, no dividers),
  replacing the shared `MenuItem`'s monospace look that made it blend. Adding a card from the
  rail jumps to it: `useShowCard` waits for the grid to draw and settle the new card (it lags a
  frame or more behind the change, found from Evan's console output), scrolls to it, then
  flashes the card and the rail item together. One "just added" flash, `utils/dom/freshFlash.ts`
  at 1.5 s (Evan's pick), shared with new Materials rows (were 1.8 s). `ConsolePanel` passes
  through HTML attributes so the card's surface can be marked (`CARD_SURFACE_ATTRIBUTE`).
- Checked: the two protocols' 122 answers identical; the every-card sample holds every fact.

**2c built 2026-11-24 (file version 11):**

- `protocol.flowCytometryPanels` (`FlowCytometryPanel`: id, title, cytometer, markers, stains). A
  Flow panel card (`FlowCytometryPanelCard`) is a frame and `shows`, nothing else; its header
  shows and renames the panel's title. A new panel is `newFlowCytometryPanel()`.
- `WorkbenchFlowCytometryCardPanel` finds the panel a card shows and hands it to
  `WorkbenchFlowCytometryPanel`; every Flow edit goes through the panel's id
  (`useFlowCytometryActions(panelId)`). The plate's stain list and recoloring, the Materials
  detector labels and the Flow names read the panels directly, shown or not, so closing a Flow card
  leaves the plate's stain painting working.
- Flow names keep the panel's id in theirs (`cocktailWellsId`, `cocktailAntibodiesId`, the
  worked-out keys), so the pool is unchanged; their "go to" and settings targets are the first
  card showing the panel (`cardIdShowing`), none when no card shows it (step 3's open question).
- `cardsShowing` and `cardIdShowing` cover both kinds of window (`ShowingCard`);
  `showFlowCytometryPanel` beside `showPlateMap`. The removal message says the markers and stains
  stay. `useCardsOf` lost its last callers and went.
- The card rail: Flow panel gets the Plate map's menu once a panel exists ("Empty flow panel",
  panels by page, "Not shown"; each entry's hint is its cytometer and marker count). The menu is
  one component for both, `WorkbenchCardRailShowMenu`, with the heading style in
  `cardRailStyles.ts`.
- Fixed while here (from 2b): a stain's places ("Plate 1 · 4") jumped by plate map id, which only
  matched a card in converted files, so on a plate map made since 2b the click did nothing.
  `stainedPlaces` now names the plate map (`plateMapId`) and the click goes to a card showing it.
- Converted by `%TEMP%/data-home/convert-v11.mjs` (v10 copies in `Old versions/Version 10`).
- Checked: typecheck and lint clean; 843 client tests (one new: a cocktail's "go to" follows the
  card showing its panel, and its count stays when none does); the two protocols' 122 answers
  identical; the every-card sample holds every fact.

### Step 3: closing is closing, deleting is deleting (no file change)

- The card's close button closes without a warning.
- The card rail's "Not shown" sections (plate maps from 2b, Flow panels from 2c) get delete for
  good beside each.
- The card's menu gets delete for good (warning and undo).
- Removing a page deletes its steps and closes its cards (decision 5).
- Tests: close then re-add shows the same data; removing a page keeps its cards' data.

**Built 2026-11-24 (no file change):**

- **A jump with no window (the open question), Evan: go with the recommendation.** A jump names
  the thing, not a card: `CardTarget` (`{ type }` for Materials, Values, Calculations, Dilutions,
  Procedure; `{ type, shows }` for a plate map or Flow panel). `useShowTarget` goes to a card
  showing it, the one on this page first; if none, `openCard` opens one at the bottom of this page
  and flashes it. Procedure counts only on its own page (each page has its own steps). Covers the
  links in workings, "Set in Materials / Dilutions", a stain's places in the Flow panel, and
  double-clicking a flow diagram step. Board names carry `origin` and worked-out groups `settings`
  as targets, so the board no longer reads `protocol.cards` at all; `firstCardIdOf`,
  `cardIdShowing`, the `materialsCardId` / `dilutionsCardId` parameters and `useProtocolWith`'s
  card filter went (`useProtocolData`). `pageBottom` replaces three copies of the page-bottom math.
- **Close:** the card's × closes with no warning; `cardRemoval.ts` and its test deleted (Evan OK).
- **Permanent removal, Evan's wording:** "Remove" with a red confirm button and a warning that it
  is permanently removed (`utils/cards/permanentRemoval.ts`, one wording for every place). Not
  "delete for good".
  - Plate map: the × on the last tab (only one left) removes the whole plate map; with more tabs
    it still removes just that plate. Evan: decide beside the plate you're looking at.
  - Flow panel: a trash icon beside the card's × (`WorkbenchFlowCytometryCardControls`).
  - The card rail: a trash icon on hover beside each "Not shown" entry.
  - `removePlateMap` and `removeFlowCytometryPanel` close the cards showing it
    (`closeCardsShowing`); removing a panel takes its stains off the plates (`unpaintStains`,
    shared with removing one stain).
- **Clear (Evan's idea):** an eraser beside Duplicate empties every well on the tab shown, after a
  warning; on the Stain side it takes off the painted stains. Shares `clearWells` with clearing
  the selection.
- **Removing a page:** warns only when it has steps ("its N steps are permanently removed; its
  cards close, and what they show stays in the protocol").
- Checked: typecheck and lint clean; 848 client tests (new: `createCard.test.ts`, removing a plate
  map, removing a Flow panel); the two protocols' 122 answers identical.

### Step 4: formulas and steps point at the number (built 2026-11-25, file version 12)

Reviewed against the code 2026-11-25 with Evan; the points below the first list were added then,
and "Built" at the end records what changed while building.

- The chosen diluent (a series' `prep.diluent` and the protocol's `diluent`) points at its
  material instead of its name, so the diluent total keeps one id through a rename (found in
  step 1).
- Saved formulas, `{…}` in steps, and a series' top dose or fold when it names a number, store the
  number's id with the name it had as a fallback; the editors keep showing and taking names.
- Lookup: by id; if the id is gone or not found yet, by the fallback name (decision 4); a missing
  one says "… was removed".
- A calculation keeps its material as a reference, joined to its name when read, the way Values
  rows already do (`joinValueName`), instead of a "PBMC …" prefix inside its saved name.
- Worked-out wording can change in later work without converting any file, since nothing saved
  holds a generated name any more.

**What a saved reference looks like.** One form everywhere a name can point at a number
(formulas, steps, a series' top dose and fold, the diluent): `{name|id}`, the name as last seen and
the number's id. Plain text that names nothing is a name still waiting (decision 4), so a file can
hold both.

- After every change (where `applyRenames` runs today), one pass links any waiting name that now
  exists, keeps each reference's name current with its number's, and re-links a reference whose
  number was removed when a number with exactly that name appears. A removed number's reference is
  otherwise left alone, so undo brings it straight back, and "PBMC vol./well was removed" shows
  the last name seen.
- The editors show names and save references; a name left as it was keeps its id.

**Converting Evan's files stays a plain script.** It leaves formula and step names as text, so
they wait by name and the app links them when the file opens; only the calculations' materials and
the diluent are matched by name in the script. Linking on open must not count as an unsaved change
or an undo step.

**Dilution numbers: not a gap after all (corrected while building).** A run's key, and so every
prep number's id, is its first series' plate id and series id (`dilutionRuns.ts`);
`sameSourceKey` only decides which series pool into one run. Only the pooling of a fold that names
a number changed: it keys on the reference's id, since reading digits out of the saved text would
pick them out of the id.

**A calculation's material copies Values rows:** the material's id with its name as the fallback
(`valueRowName`), so a removed material's calculations fall to General under their full old name,
as today.

**Every reader of `{…}` moves to the one reader:** `stepTemplate.ts`, `stepEditorContent.ts`,
`stepReadings.ts`, `flowDiagramModel.ts` and `nameUsage.ts`. Lab memory saves no formulas, so it is
untouched.

**No `nameRenames.ts`.** The new code lives in `utils/formulas/nameReferences.ts` ("reference" is
the word steps already use). Painted well names already follow a material's rename through
`utils/materials/renameFollowing.ts` (which also keeps notes in parentheses), so the plate part of
`applyRenames` is a second copy, and the whole file is deleted. Checked while building: a plate
line's own name and a rename made somewhere other than the Materials card; anything only
`applyRenames` covers moves into `renameFollowing.ts`.

- Tests: rename, remove, undo of a remove, re-add by name, a name that doesn't exist yet, a step
  reference.

**Built:**

- **Shape:** `PROTOCOL_FILE_VERSION` 12; a calculation saves `name` without its material, plus
  `materialId` and `materialName`. Formulas, steps, a series' top dose and fold, and both diluents
  stay strings holding `{name|id}`. An id is escaped (`%`, `|`, `{`, `}`), and the last `|` splits
  name from id.
- **Files:** `nameReferences.ts` holds only the saved form (read, write, split text, show by name),
  so the formula parser can read it without an import cycle. Finding a number by reference is
  `findReferenced` beside `nameKey` (the board gains `ids`). The pass is `linkReferences` in
  `referenceLinks.ts`. `linkNames` and `linkedReference` in `formulaScopes.ts` link names in
  formula text; the editor's `namesInFull` uses them too, and names kept from the saved formula win
  the match (a removed "Old count" was half-taken by a section's short "Count").
- **Store:** `reconcile` runs the pass until nothing changes (at most 3), on every change and on
  opening a file. Opening already counts as saved, so linking on open adds no unsaved change and
  no undo step. `knownNames` stays: spotting newly named plate amounts still reads it.
- **Calculations:** `insertCalculation` and `updateCalculation` take a full name and split it
  (`savedName`, the same longest-material-prefix rule as before); the board joins it back
  (`calculationFullName`), and the panel and editor read the full name from `board.ids`. Sections
  file saved calculations by `materialId`.
- **Diluent:** `diluentChoice` resolves the saved diluent to its material by id, then by name; the
  diluent total's id is the material's id (`diluentNeedId`).
- **Display:** `describeName` takes a reference; a removed one reads "was removed", and a formula
  using it says "PBMC vol./well was removed" with "Add as a value" still offered.
- **The two checks:** a plate line named for a material (cytotox's "Compound X" line) was renamed
  only by `applyRenames`, and the Values card renames a material on every keystroke with nothing
  but `applyRenames` making the plate follow. Both moved: `renameFollowing.ts` renames lines too,
  and the Values card follows on finish with the name it had at the start, as the Materials card
  does. Linking a plate name to a material (`linkPlateName`) follows too.
- **Found by Evan in the app:** renaming "Risankizumab (anti-IL-23p19)" to "Risankizumab" left
  the wells on the old name, since `renameFollowing.ts` treated a change in the notes only as "the
  description changed", and the dilution prep then missed "Risankizumab (anti-IL-23p19)
  vol./well". `applyRenames` had covered it by matching the whole old name. Now a well or line
  holding the material's whole old name takes the whole new name; one holding the bare name with
  its own notes keeps them, as before.
- **Converted:** the four samples, and Evan's two protocols after copying them to
  `Old versions/Version 11`; 1 + 14 + 2 calculations in the samples and 3 in the recall assay
  split into material and name; nothing else in the files changed.
- **Checked:** typecheck and lint clean; 861 client tests (new: `nameReferences.test.ts`, seven
  store tests, a plate line following, whole-name wells following); the 122 answers identical, both read straight from the
  files and opened through the store with every name linked.

### Step 5: one address book (built 2026-11-25, no file change)

- One lookup from a number's id to where it is saved and how to write it: `ValueSource`,
  `valueSourceOf` and `writeValueSource` move out of `valueEdits.ts` into
  `utils/values/valueSources.ts` and cover every kind of saved number (Values item, Materials
  field, typed cell count, plate count and amount, recipe amount, a series' Round to).
- Values' write cases (`writeCellValue` / `writeCellUnit` in `valueFill.ts`) go through it; its
  cell links keep only what is about showing (`need`, `worked`, `wells`). Dilutions gains plate
  numbers. The old dispatch is deleted.
- Tests: one per kind of number, written and read back through the lookup.

**Built:**

- **`utils/values/valueSources.ts`:** `ValueSource` is a Values item, a Materials field, a donor's
  cell count, a plate count or amount, a recipe amount, or a series' Round to. `valueSourceOf`
  finds it from a number's board id; `writeValueSource` and `writeValueSourceUnit` write it. The
  ids it matches come from the same builders the board uses (`materialValueId`, `countId`,
  `recipeAmountId`, now shared by the board and the Values table, and `prepRoundToId`).
- **Values:** a cell's link is `{ kind: 'saved', source }` or one of the showing-only links
  (`need`, `worked`, `wells`); the table builds the source it already knows (`countSource` for
  counts), and `cellSource` reads it. `writeCellValue`, `writeCellUnit` and `writeCount` in
  `valueFill.ts` are deleted; typing, filling blanks and removing go through the source.
- **Dilutions:** a shared prep field whose number comes from the plate (a vol./well typed on the
  wells) is now edited in place instead of read only; Round to writes through the lookup.
  `setPrepSetting` moved to `plateMap/seriesEdits.ts`, its natural home, which also keeps the
  lookup clear of an import cycle with `dilutionEdits.ts`.
- **Checked:** typecheck and lint clean; 870 client tests (new: `valueSources.test.ts`, seven
  kinds written and read back, and a dilution editing a plate vol./well); the 122 answers
  identical apart from the names of Evan's Risankizumab rename.

### Step 6: the built-in math reads what kind of number a value is, not its name (file change)

Raised while weighing what of the workbench another lab could reuse. **Decided 2026-11-24**
(Evan: "step 6 is decided").

- **The gap.** Steps 1 and 4 keep _which_ number a formula means through a rename. Nothing in
  steps 0 to 5 covers _what kind_ of number it is. The built-in math (dilutions, cell math,
  recipes, the Flow panel, Values grouping) still finds its inputs by name through the word list:
  `findTerm` / `findTermOn` in `dilutionCalculations.ts`, `cellCalculations.ts`,
  `materialRecipeCalculations.ts`, `valueTable.ts` and `formulaScopes.ts`, and `isAssaySetting`
  over `ASSAY_SETUP_TERMS` (`termList.ts`). The terms read this way: Total well vol., Vol./well,
  Extra, Cells/well, Wells, Stock conc., Mass/well, Cells/vial.
- **What breaks today and after step 5.** Rename "Total well vol." to "Final vol. per well" (or
  another lab's "Working vol.") and a formula using it still works after step 4, but the dilution
  math waits with "Total well vol." missing, though the number is there.
- **Lookups key on whose number it is too.** They search `<owner> <term>` (e.g. "Raji Cells/well",
  "Medium Mass/well", `''` for Assay setup), so the tag would record both the kind and its
  material (or Assay setup) by id, the way Values rows already keep their material
  (`joinValueName`).
- **Proposal.** A value saves its kind (e.g. Well volume) by id. Typing a name the word list knows
  sets it, as recognizing works today. Any other name can take one from a "This is… ▸" menu. The
  built-in math reads the tag, not the name, so renaming or rewording changes only what is shown.
  The word list stays for recognizing what is typed.
- **The tag is kind + container + owner.** Vol./well and Vol./tube are one term on two
  containers (`perLabwareKind`), so the tag keeps which container, as the lookups do today.
- **Answered 2026-11-24 (Evan left these to Claude):**
  - _Retyping the name:_ one rule, no hidden state. A name the word list knows sets the tag to
    that kind, whoever set it before; a name it doesn't know leaves the tag alone. Renaming "Total
    well vol." to "Vol./well" means the number changed meaning; renaming it to "Final vol." keeps
    it a well volume.
  - _Two values with the same kind and owner:_ the math needs one number, so there is one per
    material per container (one per protocol for Assay setup). Picking the kind from the menu
    moves it there ("Well volume is on Total well vol. — move it here?"). Typing a second one
    flags both, as a name used twice is flagged today, and the math waits until one changes.
  - _How it shows:_ nothing new when the name already says it, so ordinary protocols look as
    today. A square tag shows only when the name doesn't say it (set from the menu). "This is… ▸"
    sits in the value's menu beside "Move to…" (`WorkbenchValueItem.tsx`). Look settled from a
    mock when built.
  - _`formerly` spellings:_ kept. They are spellings typing recognizes ("Count" still files into
    the cell count); tags replace reading names in the math, not recognizing what is typed.
- **Split (agreed 2026-11-26):** 6a saves kinds and moves every lookup to kind and owner by id,
  with nothing visible changing; 6b adds the "This is… ▸" menu, the square tag and the flag for
  two values of one kind and owner, from a mock.
- **Scoped 2026-11-26.** Every lookup goes through `findInForms` in `termLookup.ts` ("owner +
  spelling" on the board), from about 20 places in 8 files (dilutions, cell math, recipes, Flow,
  Calculations suggestions, the Values table, Values and insert-list grouping by
  `isAssaySetting`). Owners are passed as spellings: a donor's name, a material's full and bare
  names, a mix's names, `''` for Assay setup. Most numbers the math reads are made by the app
  (Materials fields, plate amounts and counts, well counts, cell counts, the generated cell and
  recipe numbers); only typed Values items and the scientist's own formulas have free names.
  Evan's typed values are all named exactly a word from the list.
- **6a plan:**
  - Every `Term` gets a `key` that never changes (its word can, as `formerly` shows).
  - A typed Values item and a calculation save `term` (`key` and container noun). One pass, beside
    `linkPlateNames`, applies the decided rule: a name the word list knows sets it, any other
    leaves it.
  - A board number carries `kindOf` (term key, container noun, owner). The owner is one thing: a
    material id, a donor id, a mix row id, `''` for Assay setup, or `name:` plus the text for a
    painted subject that names nothing. Each source stamps its own: Materials fields from the
    catalog field (not the scientist's relabel), Values items from their row and saved term,
    calculations from `materialId` and saved term, plate amounts and counts from the painted
    value's link (step 7), well and cell counts from their material or donor, the generated cell,
    recipe and Flow numbers from their subject.
  - The lookup reads an index by kind built beside each name map, keeping each map's
    first-or-last-wins order so no answer moves; callers pass owner ids.
  - `isAssaySetting` reads the saved term.
  - File version 14; converted through the app's pass; the 122 answers identical.

- **6a built 2026-11-26 (file version 14):**
  - **Schema:** a typed Values item and a calculation save `term` (`SavedTerm`: `key`, `noun` for
    a per-container word, `of` for an owner a loose name puts in front, like "Surface" in
    "Surface cocktail vol./well"). Every `Term` in `termList.ts` has a `key` from its constant.
  - **The rule:** `keepRecognizedTerms` (`terms/savedTerms.ts`), beside `linkPlateNames` in
    `linkReferences`: a name the word list knows sets the term, any other leaves it, so renaming
    "Total well vol." to "Final vol." keeps a well volume. `termOfName` takes the longest word
    that ends the name, then a current spelling over a former one, then a fitting unit. Found
    while testing it: a loose name's front part counts as an owner only when it names a material
    (full, bare or short), a donor, a Flow staining or a painted name; otherwise "Final vol."
    read as Vol. of "Final".
  - **The board:** a number carries `kindOf` (term key, container, owner), stamped where it is
    made: Materials fields from the catalog's own label for the unit (not the scientist's
    relabel), Values items from their row (material, mix row) or the owner their name puts in
    front (`ownerNamed`), calculations from `materialId`, plate counts and amounts from the
    painted value's link (`linkOwner`), well and cell counts from their material or donor, the
    cell math's own cells/well, wells, cells per vial, needed and plating conc., and Flow's per-well
    amounts. `KindIndex` (`kindIndex`) is built beside each name map in the same first- or
    last-wins order, and `SolvedBoard.kinds` holds the board's.
  - **The lookups:** `findTerm`, `findTermOn` and `sampleNounsOf` read the index by owner id;
    dilutions, cell math, recipes, Flow, Calculations suggestions and the Values table pass ids;
    `isAssaySetting` reads the saved term (Values and insert-list grouping).
  - **Checked:** typecheck and lint clean; 880 client tests (new `savedTerms.test.ts`: a known
    name sets the kind, an unknown rename keeps it and the math still finds it, a known rename
    changes it; `termLookup.test.ts` rewritten for kinds and front-part owners); the four samples
    and Evan's two protocols converted through the app's own passes (v13 copies in
    `Old versions/Version 13`); the 122 answers identical, read and opened. Evan's typed values
    and his "Working concentration" formulas all took their kinds; none uses a front-part owner.

- **6b built 2026-11-26 (no file change; Evan asked to go ahead without a mock and without
  checking in the app, trusting the tests):**
  - A loose value (Assay setup or unsorted) gets "This is…" beside "Move to…" on hover
    (`WorkbenchValueItem.tsx`), listing the Assay setup kinds in each container the protocol uses
    (`looseKindChoices`), each saying "this one" or "now on <value>" where another loose value has
    it, and "None" when the value's kind came from the menu. Picking one moves it off a value
    whose name doesn't say it (`setLooseTerm`); the pass never undoes a choice, since a name it
    doesn't know leaves the kind alone.
  - A square tag after the name shows the kind only when the name doesn't say it
    (`isTermUnsaid`, `termWord`).
  - Two of the scientist's own values or formulas with one kind and owner are both flagged red
    (`SolvedBoard.takenKindIds`, `doubledKindIds`), in Values, the table and the Calculations
    editor, with "Another value is also … ; the math waits until one changes" on a loose value;
    `kindIndex` leaves that kind out, so the math waits.
  - **Checked:** typecheck and lint clean; 883 client tests (`savedTerms.test.ts`: the tag, the
    move with where it was, and two of one kind flagged with the math waiting); the 122 answers
    identical, read and opened.

- Then W114 step 5 resumes.

### Step 7: painted names point at their material (built 2026-11-26, file version 13)

Added 2026-11-25 after Evan renamed "Risankizumab (anti-IL-23p19)" to "Risankizumab" in step 4's
check (see step 4, "Found by Evan in the app").

- **The gap.** Step 4 made formulas and steps point at a number by id; a painted name still found
  its material by matching its text (`findMaterial`, `materialSampleCounts`), so a rename was copied
  onto the plate by text rules (`plateFollowsListRename`, called from four places) and any case the
  rules missed left the plate on the old name.
- **Correction.** The name is not copied into every well: a plate line keeps a short list of
  values (`{ id, text, color }`) and each well points at one by `valueId`. The link sits on that
  value, once, and on a line named for a material.
- **Evan's files.** Every painted name is one material by its whole name, one by its short name
  (HKCA), one donor (the six D-numbers), or plain text. The cytotox sample paints co-culture wells
  ("Raji-Luc + T cells"), which name two materials, so a name keeps every material it mentions.
- **Decided 2026-11-26 (Evan):** renaming a name on the plate renames the material everywhere, the
  Materials card and every plate map following; the old exception (only when no other well used
  the name) is gone. If the new name is another material or donor, the name points at that one
  instead.
- **Settled without asking (from decision 4 and the doc's open points):** a removed material's
  wells keep its last name and link again when a material with that name appears; a well's own
  notes in brackets stay its own and only the name in front follows; text naming no material stays
  text.

**Built:**

- **Schema:** plate lines and their values gain `links` (`MaterialLink`: `materialId`, `donorId`
  for a donor, `name`, the name as last seen, and `shortName`, the material's short name as last seen), merged with the value or line in
  `normalizePlateMap`. File version 13.
- **`utils/materials/plateLinks.ts`:** `mentionsFinder` (every listed material, by whole, bare or
  short name, and every donor a text mentions, as the well counts matched before), `linkedTo` (a
  link's material and donor now) and `namedTarget` (among a name's links, the one the whole name
  is, for the math that needs exactly one material).
- **The pass:** `linkPlateNames` in `renameFollowing.ts`, run first in `linkReferences` (the
  store's reconcile and on open). For each line name and value: when a linked material or donor
  has a new name, the mention in the text follows (the whole name, the full name inside a longer
  text, or the bare name with the well's notes kept; a changed short name the same way, and the
  full name when the short name is cleared), then the links are taken afresh from what
  the text mentions. A name retyped to something else simply links to what it now names.
- **Plate to material:** `renamePlateValue` (the legend) and `followWellEdit` (the well editor,
  when no well still shows the old entry) rename the material or donor the old name was, unless
  the new name already is one.
- **Readers:** well counts (`materialSampleCounts`) count the linked materials; plated cells, the
  dilution stock (`runMaterial`, `stockFor` now taking the material) and the "add to Materials"
  offers read `namedTarget`. The Values table rows and calculation sections still file by the
  painted text, which is now always current; step 6 moves them to ids with the rest of the owner
  lookups.
- **Deleted:** `plateFollowsListRename`, `materialFollowsPlateRename` and their name lookups;
  the name-at-start bookkeeping in the Materials, donor and Values cards (and the Materials cell
  editor's enter callback that only served it); the well counts' text matching (`wellTexts`).
- **Found by Evan in the app (2026-11-26):** renaming "Ustekinumab (anti-IL-12/23p40)" to
  "Ustekinumab" on some wells made a new legend entry, offered no "Rename everywhere", and left the
  material alone: the offer and the rename both treated "same name without brackets" as the well's
  own notes changing. One check (`nameChangeOf`) now drives both: a plate holding the material's
  whole name renames it to exactly the new text (unless only a bracketed note was added), one
  holding the short name changes the short name, and one holding the name plus its own notes
  changes the name in front.
- **Closed on the way:** a plate painted with a short name never followed a change to it (before
  step 7 either); asked by Evan, now it does.
- **Fixed on the way:** `nameWithoutNotes` left "STX )" for a name with notes inside notes; it
  now removes the innermost brackets first.
- **Checked:** typecheck and lint clean; 876 client tests (`renameFollowing.test.ts` rewritten:
  linking, following with notes, whole names, line names, two materials in one name, removal and
  return, donors, short names, merging, the legend and well-editor renames); the four samples and Evan's two
  protocols converted through the app's own pass (v12 copies in `Old versions/Version 12`); the
  122 answers identical, read straight from the files and opened through the store.

**Order:** 0 clears the old-version code so every later step changes one file shape. 1 is small
and independent. 2 is the foundation, 3 makes it visible, 4 and 5 build on it, and 6 builds on
1, 4 and 5. 7 builds on 4 and comes before 6, since 6's lookups by owner need the plate's
subject to be a material, not a text (built 2026-11-26).

### Step 8: a dilution series belongs to the protocol (designed 2026-11-27, file change, not built)

Added 2026-11-27 after Evan's rule that nothing is locked to the card it usually lives on (see the
plan's Resume here, with the sweep that found this and the rest).

- **The gap.** A series exists only on a plate map (`plateMap.series`); its points and replicates
  are counted from painted wells; the Dilutions card is a window onto plate series and is empty
  without them; two plates share one prep when their drug, top and factor read the same
  (`sameSourceKey`), a match by spelling.
- **Decided 2026-11-27 (Evan, from `dilution-without-plate-mock.html`):**
  - The Dilutions card starts a series: "+ Add dilution", a material from Materials (or a new
    one), then a **Series** row (Top conc., Dil. factor, Points, Replicates per point) above the
    prep settings it already shows. The tube strip and notes work with no plate.
  - The other way round: a series on the card gets "Put on a plate…"; on a plate, selecting wells
    and choosing Dilution lists the protocol's series above "New series…", and picking one paints
    its points across the selection, a row per replicate, those wells pointing at the series.
  - Once painted, Points and Replicates are counted from the plate (teal, a plate mark, "from
    P1"); either can be typed over, with a small ↺ back to the plate's count. Painting a series
    wider than the selection asks once, "8 of 12 fit", Keep 12 or Use 8.
  - No sentences about mismatches (Evan: too wordy): the tube strip marks them. A tube the plate
    doesn't use is faint and dashed; a point the plate uses with no tube made is an empty amber
    outline; hover says which.
- **Design (to confirm while building):**
  - `protocol.series`: each series has an id, a material link, and either top, unit and
    dilution factor with prep settings (Round to, diluent) or a typed list of values. Typed points
    and replicates are saved on the series and win over the plate's count when present. A plate
    keeps only placement: each well's `seriesId` and `seriesPoint`, and the direction it was
    painted in. A list series moves too, so a series has one shape and one home (my call: no
    visible change).
  - Plates pointing at the same series id share one prep; `sameSourceKey` goes. The file
    conversion turns each group `sameSourceKey` pools today into one protocol series.
  - Points and replicates become board numbers of their kind owned by the series, plate-counted or
    typed, so the prep reads them like any other number, and Diluent total reads
    `Diluent per point × (Points − 1)` instead of a bare 11.
  - Removing a series on the Dilutions card ("Remove", red, with the permanently-removed warning)
    removes it and its painting; clearing wells on a plate leaves the series.
- **Proposed slices:** (8a) the schema, the conversion, and the prep reading protocol series and
  their counts (no visible change beyond merge by id and the named points); (8b) the Dilutions
  card starting a series, the Series row, the strip marks; (8c) painting an existing series on a
  plate, with the fit question. Counts for cell prep and Flow cocktails follow as their own step,
  on the same board-number pattern.
- **8a as built (2026-11-27, file version 16): a pure move, no change in behaviour.**
  `protocol.series` holds every series by the id its plate gave it, so the board ids built from it
  (`<plate>:s:<series>:top`) and every saved reference stay as they were; the plate keeps only its
  wells' `seriesId` and `seriesPoint`. Every helper that read `card.series` takes the protocol's
  series after the plate (`seriesById`); per-plate caches that read series are keyed on both
  (`cachedPerCardWith`); the plate update hook hands its recipe the protocol draft too, so painting
  writes the series in the same edit. Narrowed from the design, each for a reason:
  - Pooling stays by `sameSourceKey` until 8c. Merging by id before the plate can pick an existing
    series would split a drug painted twice into two preps.
  - The named points move to 8b: a plate's own points number (`s:<series>:points`) is not the
    prep's count when pooled plates differ, so the name waits for the series' own Points number.
  - `direction` stays on the series until 8c, when one series can be painted on several plates
    and the direction moves to the plate.
  - Pruning a series no well uses moved out of `normalizePlateMap` (a plate cannot see the
    protocol's series) into `dropUnpaintedSeries`, run by the store after plate edits; 8b removes
    it, since a series may then exist with no plate.
  - Duplicating a plate tab still copies its series under fresh ids, into the protocol.
    Converted by `%TEMP%/data-home/convert-v16.mjs` (stops on any id two plate maps share; none
    did); Evan's files copied first to `Old versions/Version 15`; 122 answers identical, read
    straight from the files, opened through the store and linked.
- **8b split in two (2026-11-27):** 8b-1 the series owns its numbers, 8b-2 the Dilutions card.
- **Decided 2026-11-27 (Evan):** a series' numbers drop the plate from their names: "Risankizumab
  top conc. on P1 - Flat bottom" becomes "Risankizumab top conc." (Evan: "cleaner ... relates to
  the thing I'm diluting"). A second series of the same drug is numbered the way prep lines
  already are ("Drug X top conc. 2", a "series 2" row in Values), replacing the plate's "in
  Jurkat" / "on Copy" tags.
- **8b-1 as built (2026-11-27, file version 17):** each series (each pooled run) has its own
  Top conc., Dil. factor, Points and Replicates (`seriesNumbers.ts`, ids `series:<id>:<field>`),
  generated beside the prep and always on the board, even when a scientist's own formula takes a
  prep line's name. Points and Replicates are counted from the plate unless typed on the series
  (`points`, `replicates`, saved strings; clearing one goes back to the plate's count), so the
  prep, its summary and the tube strip read `runCounts`, and Diluent total reads
  `Diluent per point × (Points − 1)`. The plate no longer makes its own series numbers: its named
  amounts are only well amounts again, so `plateAmounts` and `plateValueRows` take the plate
  alone. Values shows the four numbers on the drug's row from the series (origin `dilutions`,
  "Read from Dilutions", "Changing it here changes the dilution"), Replicates now among them; the
  address book gains a `series` source, so they edit in place in Values and in workings. Removing
  a whole dilution from Values goes (8b-2 puts Remove on the Dilutions card). Converted by
  `%TEMP%/data-home/convert-v17.tmp.test.ts` (the app's own runs map each old
  `<plate>:s:<series>:<field>` and `<run>:prep:busiest` id to the series' id; one procedure step
  in Evan's Nov 5 file moved, now reading "Risankizumab dil. factor"); v16 copies in
  `Old versions/Version 16`; 122 answers identical read and opened.
- **8b-2 as built (2026-11-27, still file version 17, built before 8b-1 was committed):** a series
  saves its material (`materialId`), set on the card when started and kept from the plate's link
  for a painted one (`linkSeriesMaterials`, in the reference pass), so a series no plate holds is
  still named for its drug. `dilutionRuns` adds every series no plate holds as its own run, and a
  run's key is now its series' id (was plate + series, so its prep lines would have changed id the
  moment it was painted); a run carries `seriesIds` and every write goes through them.
  `dropUnpaintedSeries` is gone: clearing a series' wells leaves it on the Dilutions card, "not on
  a plate". With no plate and no typed Points or Replicates the prep says "Type how many points and
  replicates this series has, or paint it on a plate." The card: "+ Add dilution" picks a material
  or types a new one (the Flow panel's pick, moved to `board/WorkbenchMaterialPick`), starting a
  blank series (`startSeries`); each series gets a Series row (`WorkbenchDilutionSeriesRow`: Top
  conc. in Values' amount box, Dil. factor, Points, Replicates), a count read from the plate shown
  with the plate mark and typed over on click, a typed one with ↺ back to the plate's count; the
  tube strip draws a tube the plate doesn't use faint and a point the plate uses with no tube as an
  empty amber tube (hover says which), from `platePoints` on the prep; Remove (red, beside the
  name, "permanently removed" warning) deletes the series and clears its wells
  (`removeSeriesEverywhere`). The settings boxes moved into `WorkbenchDilutionSetting`, shared by
  both rows. The v17 converter also moves prep references to the series key; it was re-run from the
  v16 originals, moving 5 references in Evan's Nov 5 procedure step.
- **Set once, matches everywhere (2026-12-13, no file change; Evan's rule):** a drug's Top conc. (or dil., or amount),
  Dil. factor, Points and Replicates saved in its Values row and the ones on its first-made dilution are one number:
  the store keeps them equal after every edit, the side just edited wins (`matchSeriesToValues`, in the reference
  pass), and Values shows one cell. The same kinds in Assay setup are read live by every dilution whose box is blank
  (`inheritedSeriesValue`), shown faded, before the plate's counts. A top that names a value always uses that value's
  unit (`seriesUnit`), and Dilutions' unit box edits it there.
- **8c as built (2026-11-27, file version 18):** plates share a prep by pointing at the same series:
  `dilutionRuns` groups by series id and `sameSourceKey` is gone. The conversion merged the series
  pooling had joined (each of Evan's Nov 5 drugs had a second series from duplicating the P1 tab;
  P2's wells now point at the first) and moved direction off the series onto each plate
  (`plateMap.seriesDirections`, pruned by `normalizePlateMap` with the plate's wells), so one series
  can be painted different ways on different plates. Duplicating a plate tab now shares its series
  instead of copying them. On the plate, the Dilution form for wells with no series offers "Use · A
  dilution already made" listing every dilution (name · top, factor · points); picking one paints
  only the selected wells (`paintSeries`, numbered on their own, in the direction the series already
  has on that plate or the form's), puts the wells on the line that already holds this plate's dilutions (`dilutionLineOf`; found by Evan, whose picked Drug X landed on a line of its own and showed as an outline, or nothing when set to Fill), carrying the row's name or the series' material there, makes Replicates
  the plate's rows, and paints no further than a typed Points; a selection narrower than a typed
  Points asks "N of M fit" with Keep M or Use N (`seriesFit`). Painting keeps a series' typed counts
  and material (`writeSeries`), and editing renumbers only the block the selection touches (the
  selected wells and the series' wells joined to them), so a series in two blocks on one plate
  keeps each block's points. Remove on the Dilutions card now clears the dilution's wells too, label and all (Evan: removing Drug X left "Drug X" flat on the plate), leaving whatever else those wells hold. The form's "Remove dilution" became "Clear from the plate" (the series
  stays on the card). A series not on a plate gets "Put on a plate…" on the Dilutions card,
  opening the plate map, its hover saying to select wells and use it. Converted by
  `%TEMP%/data-home/convert-v18.tmp.test.ts` (v17 copies in `Old versions/Version 17`); 122
  answers identical read, opened and linked.

### Step 9: counts the math reads are typed or counted, never plate-only (decided 2026-11-28)

From the sweep under the plan's Resume here: cell prep and Flow cocktails read painted wells
directly, where recipes find a number of a known kind wherever it lives.

- **Decided 2026-11-28 (Evan):**
  - With no plate, a cell's Wells and Cells/well are typed on its row in Values.
  - One donor: listed in Materials and the whole well count is that donor's, so a material with a
    single donor reads the numbers typed on the material's row. Several donors: they go on a plate,
    which says where each goes and how many of each are needed; no per-donor typing.
  - A Flow cocktail is a mix (Evan: "it's composed of buffers and the antibodies"). It is still
    built on the Flow panel, and also shows in Materials as a mix using the recipe math, as long
    as that is not needlessly redundant or hard to read. Rarely if ever made without a panel.
    Step 10, mocked first (file change).
  - Per-plate and total counts of one thing ("Drug X wells" on P1 vs across every plate) must
    read as different numbers; the total is the one Evan cares about. Step 9b.
- **9a as built (2026-11-28, no file change, checked by Evan in the app):** "Cells to prepare" runs for every cell subject on
  a plate or with a typed Wells in Values (`platedCells` adds `typedNouns` from the material's
  Values row, cell materials with at most one donor only), so the Values needed marks follow too.
  A typed Wells or Cells/well (found among Values numbers by kind) wins over the plate's: the
  cells placed become `Wells × Cells/well`, where before they were the painted sum whatever was
  typed. With nothing typed the painted sum stays, so cells/well that differ across a plate still
  add up; typed Wells with differing cells/well asks for one Cells/well. No plate and no
  Cells/well asks for "<material> cells/well" in Values. Values suggests Wells on a cell
  material's row. Typing over the plate's own Wells box waits for 9b. The cocktail's well count
  moves to step 10, where it becomes the mix's Wells like a recipe's, instead of a stopgap here.
  Checked by five new `cellCalculations` tests and the samples' recorded answers; Evan's v18
  protocol files are not on this computer, so their 122 answers were not rerun.
- **Found for 9b (2026-11-28):** with a drug on two plate maps, every plate's count was named
  "Drug X wells", so only the first plate's kept the name and the kind: P2's and the total across
  plates were hidden, and recipes, suggested formulas and Values' Wells read P1's 3 where the total
  was 5. "Wells used" and "96-well plates" the same. Several plate tabs inside one plate map were
  already summed by that map's counts.
- **9b-1 as built (2026-11-28, no file change):** with more than one plate map, each map's counts
  are named for it ("Drug X wells on P1", `plateCountName`) and carry no kind; the totals across
  maps take the plain names and the kinds the math finds: a material's wells (`wellCountNames`, no
  longer hidden) and the sums of Wells used and of each labware count (`plateTotalNames`, ids
  `plates:<count key>`, stepping aside for a name the scientist uses). One plate map is unchanged.
  Values shows the total on the drug's row and each map's count under it, named for its map. Not
  covered: amounts per well (a cells/well on two maps) still share one name. Checked by
  `plateCountNames.test.ts` and a two-map Values test; 919 client tests. Found by Evan in the
  app: a new plate map card was also titled "Plate map", so two maps' counts collided again (and
  every header, rail entry and Values row read the same). A new or duplicated plate map is now
  numbered (`addPlateMap`): a lone map stays "Plate map"; adding a second renames an untitled
  first to "Plate map 1" and names the new one "Plate map 2" (Evan: "if there's a Plate Map 2
  there has to be a Plate Map 1"; no parentheses, matching the "Plate 1" tabs); a freed number is
  reused; a title the scientist typed is never renamed. A duplicated map is named for the one it came from ("Plate map 1 copy", "P1 copy", a second "Plate map 1 copy 2"; review round, 2026-11-29). The number is
  saved, so deleting one map never renumbers the rest. Maps already sharing a title keep it.
- **9b-2 as built (2026-11-28, decided with Evan):**
  - Typing over a plate's count is gone (Evan: "if I highlight wells on a plate I'd expect it to
    be the count that I marked"): `plateMap.counts` leaves the schema, a count is always the wells
    painted, and plate counts in Values are read-only. No file version change: the reader drops
    the unknown field, so older files open and any typed count in them is ignored. The four
    samples lose the field (`everyCard` had "used:well": "8").
  - With several plate maps, Supplies gets a **Plates** row holding the totals across maps (Wells
    used, each labware count) with each map as a branch under it, named for the map, holding its
    own counts (Evan: "Plates ------ total number then a branching of each plate"). A Plate
    material listed in Materials no longer takes a map's counts then; with one map nothing
    changes.
- **9b-3 as built (2026-11-28, found by Evan in the app):** a drug's plate-by-plate branch in
  Values showed only when its line was set to Fill, because a map made its own counts only for the
  line that fills the wells (`valueCounts` read `colorLineOf`); its row swatch, outlined for a band,
  read as part of the same problem. Every line's values are now counted, the fill line first and
  each name once per map, so the branch shows whatever a line shows as. Swept: everything else that
  reads the fill line only decides how things are drawn (well colors, legend, row swatches, which
  follow the mark on purpose); counts were the only data that depended on it.

### Step 10: a staining mix is a mix, and the stain-mix section is redone (decided 2026-11-28)

Walked through the Flow panel with Evan, who found the stain-mix section "VERY confusing".

- **One word: Mix.** A cocktail is a mix (Evan: "a mix is a mix"), so the app says Mix on every
  card: the Flow panel's Cocktail heading, "Cocktail vol./well" and the automatic names ("Full
  stain Surface mix"). A scientist may still name one "Surface cocktail"; it is only a name.
  Recorded in `WORKBENCH_WORDS.md` when built.
- **Materials lists each staining mix on one line** (name, buffer, wells, total to make) so it
  can be named in a step and shows on the bench sheet; the breakdown lives on the Flow panel
  (picked from `cocktail-as-mix-mock.html`, layout B; Evan: Materials is for record keeping, not
  for how to mix).
- **Bench workflow it must serve (Evan):** count the wells getting the stain, make enough for all
  of them plus extra (dead vol.), dispense a set volume per well (20, 50 or 100 µL, chosen per
  experiment). Shows how much antibody goes in each well, but leads with how much of each to pull.
  Mixes are made separately, never a master mix split into FMOs.
- **Buffer: one top-up, any number of fixed amounts.** Each mix names the buffer it is made up in
  (a material, nothing hard-coded); it fills what the fixed amounts leave ("Stain buffer to add").
  Anything else, a second buffer included, is an added material with its own amount per well
  (e.g. 50 µL per test). Fixed amounts over the volume per well read "Over by 5 µL". Evan's
  two-buffer case was an example of the pattern, not a spec.
- **Staining step is picked, not typed:** Viability, Fc block, Surface, Secondary, Intracellular,
  in protocol order.
- **Every staining reagent's Amount takes the antibody's choice** (1:N, µL per test, µg/mL):
  Fc block was locked to µL per test and dyes and multimers to 1:N.
- **A stain's Add list offers "New material…"**, so Fc block can be added without a trip to
  Materials.
- **Stains (open):** starting a Viability or blocking stain means picking Full stain and renaming
  it. Evan's thought: offer named starts (Full, Surface, Viability, Block, Secondary) grouped the
  way the controls are.
- **10b as built (2026-11-28, optional fields, no file version change):** a panel saves its default
  `buffer` and a stain its per-step `buffers` override (older files open with none picked); the
  Buffer type gets the staining Amount so a second buffer can be a fixed amount per test. Each mix
  works out, per container and summed, `<mix> to make` (Staining vol./well × wells × (1 + Extra)),
  `<mix> <reagent> to pull` for every antibody and added material (added materials now get a
  per-well amount like antibodies), `<mix> buffer vol./well` (Staining vol./well minus the fixed
  amounts) and `<mix> buffer to pull`; the antibody share ("… antibodies", `MIX_ANTIBODIES`,
  `MarkerDose.share`) is gone. The Mixes section is layout C from `mixes-section-mock.html`: a
  settings line (Staining vol./well and Extra edit their Values numbers in place, `settingOf` /
  `writeSetting` in `utils/values/valueSettings.ts`, shared with the Dilutions card, whose setting
  box moved to `board/WorkbenchSetting`; Buffer is the panel default), then a table grouped by stain,
  each mix a block (tinted header naming the step, step-colored bar, space between) with Made up in,
  Wells, Per well and To pull, each reagent's amount editable in its row, the buffer to add last or
  "Over by … per well"; a mix shared by stains is listed under its first and read "same mix as …"
  under the others (`flowCytometryMixSheet.ts`). With it the sweep's fixes: "No staining step yet",
  "Needs a staining step", "Needs a Staining vol./well", Other reagents, Staining vol./well.
  Then, from Evan in the app (same round):
  - The shared dropdown can search (`isSearchable`, typing narrows the list, an option marked
    `isAlwaysShown` stays): used by every material picker and the Materials Type picker, so a new
    material's category is found by typing. The buffer pickers are `WorkbenchMaterialPick` showing
    the current choice, wider, with "New material…" (and "No buffer" on the default).
  - The Stains table is a tree (`stain-tree-mock.html`, Evan: "more or less what I was envisioning
    for the full stain"): the stain row is what is painted on the plate; a stain using more than one
    step gets a branch per step in its color (`stainBranches`), each offering only that step's
    markers and holding that step's other reagents with "+ Add", so one material can go in two
    steps (BV buffer under Surface and Intracellular) and the "in [step]" picker is gone
    (`setPlusStaining` removed); the stain row keeps ticks for markers of steps it doesn't use yet;
    a one-step stain stays one row. Evan decided against several stains per well: a step shared by
    stains already pools into one mix.
  - An added reagent saves its own amount and unit on its line (`plus[].amount`, `plus[].unit`,
    optional), because one material can be used differently per step (50 µL per test in Surface,
    1:2 of the staining volume in Intracellular); empty, it falls back to the material's Amount.
    Its per-well volume is named per use ("Full stain Surface BV buffer vol./well"), stains whose
    added amounts differ no longer pool into one mix, and the Mixes table shows the amount.
  - **10c as built (2026-11-29, no file change):** Materials shows a read-only **Staining mixes**
    section after its groups, one line per staining mix across every Flow panel: name, buffer (or
    "No buffer picked"), wells, "Make …", and a Flow panel button that opens the panel
    (`stainingMixLines` over `mixSheet`, `WorkbenchMaterialStainingMixesSection`). Each mix is also a
    board item named for it (group "Staining mixes", hover "Made on the Flow panel", pointing at
    "<mix> to make"), so steps can insert and name it and the insert list and blanks offer it; "From
    your steps" no longer offers a step's mix name as a new material (a known board item that is not
    a listed material is skipped, after an amount as well as after a cue word). Found in review: a
    mix whose name another panel's mix already holds says so on its line instead of a bare dash, and
    a buffer since set aside or removed says that rather than "No buffer picked". The bench sheet
    waits for slice 4, the export.
  - **Review of 9b, 10a and 10b (2026-11-29, no file change), checked against the code with Evan:**
    a duplicated plate map is "<title> copy" (`addPlateMapCopy`), never a new number, so it reads as
    a copy (Evan); the totals across plate maps are matched by name, so a plates-only map and a
    tubes-only map give "Wells used" and "Tubes used" apart (ids `plates:used:<noun>`), and a painted
    label that is not a material ("Vehicle wells") keeps its plain name as a total too (ids
    `painted:<value>`, not shown on the Plates row); stains with the same markers but a different
    buffer for a step are two mixes (Evan: "it's 2 mixes for sure"); an added reagent given a unit
    other than its material's but no amount says "Needs an amount" instead of quietly using the
    Materials amount; a searchable picker does nothing on Enter when nothing matches (it threw), and
    a material picker carries the typed search into its "New material…" box. Dropped from the
    review: a same-named stain's own amount (10c's "rename a stain" already covers it), and old ids
    and reagents with no step (only files saved on this branch).
- **Later (Evan):** a pass over the material guesser so every type's fields fit what it shows and
  what a scientist needs.

- **10a as built (2026-11-28, no file change):** Cocktail becomes Mix on screen and in code
  (`flowCytometryMixes.ts`, `WorkbenchFlowCytometryMixes`, types `Mix`, `StainingMixes`,
  `PanelMixes`, `panelMixes`, `MIX_VOLUME_PER_WELL`, `MIX_WELLS`, `MIX_ANTIBODIES`), keeping saved
  term keys (`cocktail-volume-per-well`, …) and worked-out ids; the staining step is a picker
  (`panelStainings`: the five steps in protocol order, a spelling already in use kept in its place,
  other steps in use after); Fc block, dyes and multimers take the antibody's Amount choice
  (`stainingAmount`, Fc block still defaulting to µL so saved amounts keep their meaning); a
  stain's Add list offers "New material…" (`createPlus`, the Dilutions card's guess-and-create);
  a boxed Stains group holds Full stain and a start for each step in use (`stepsInUse`,
  `stepStain`: that step's markers, a secondary's marker in the secondary's step, named for the
  step and renamable as before). Found by Evan in the app: an added material's step picker beside
  it was unclear ("what's the logic of it if I'm purposely putting it with the viability stain"),
  and picking Fc block moved it into a mix of its own. A stain whose markers are all one step now
  hides the picker and adds materials to that step (`stainSteps`); a stain spanning several steps
  shows it as "in [Surface ▾]" with the hover "Which of this stain's mixes it goes in", defaulting
  to the stain's first step; a material sitting in another step than its one-step stain still shows
  it. The staining pickers have a fixed width (`STAINING_PICK_WIDTH`), since the quiet picker's
  arrow appearing on open widened the column and shifted the table.

## Code standards for this work

From `AGENTS.md`, `docs/audit-prompt.txt` and `docs/audit-rubric.md`, applied at write time:

- **Schema first:** every saved shape changes in `@odysseus/shared-schemas`; client types derive
  from it (`z.infer`), never hand-rolled.
- **No zombie code:** what a step replaces is deleted in that step (listed per step), after
  grepping every import form, barrel re-exports included. No upgrade code: the app reads one file
  shape, and conversions are throwaway scripts outside the repo (decision 6).
- **No parallel systems:** one home per kind of data, one address book, one way to close a card.
- **No convenience wrappers or speculative exports:** readers use the home directly; nothing is
  exported without a caller in the same step; no homes for unbuilt cards.
- **Names:** app words first (`WORKBENCH_CODE_NAMES.md`, `WORKBENCH_WORDS.md`); a new file is named
  for what it holds and sits beside its siblings (`valueSources.ts` in `utils/values/`,
  `nameReferences.ts` in `utils/formulas/`); no generic names.
- **Zero comments:** strip headers and comments from every file a step edits; only `PITFALL:` lines.
- **Formatting:** Prettier on touched files only; commits by bash heredoc, when Evan says.

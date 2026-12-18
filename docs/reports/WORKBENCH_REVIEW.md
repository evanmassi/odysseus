# Workbench review (2026-12-10)

Pre-export review of the whole workbench: 12 reviewers (11 slices plus one tracing the seams between cards) and
mechanical sweeps. Baseline before any fix: typecheck, lint, 104 test files / 850 tests.

## Resume here

- **Done and pushed:** group A (`4e2b6480`), group B (`6566b076`), group C (`4a63b311`), group D with E7 (`9ffca46a`,
  protocol file v22) and group F with E1 and E3 (`923b7be1`, 2026-12-13) on `feature/workbench`. Gate after F:
  typecheck, lint and 190 test files / 1720 tests for the whole client, and a production build. Evan's four protocols
  were converted to v22 (v21 copies in `Old versions/Version 21`) with every name and answer unchanged.
- **Also done and pushed:** everything under "Settled after F" below (the commit after F, 2026-12-13): Evan's answers to what was waiting, F62–F70 and the
  arrow keys. Gate: typecheck, lint and 199 test files / 1854 tests; his four protocols checked old against new, 1,221
  names, answers, wells and Values cells with none different.
- **Group G done and pushed** (2026-12-13, the commit after `b87224d7`), all five steps: dead code, unneeded exports, duplicates, moves and
  renames, outdated tests. Gate: typecheck, lint and 202 test files / 1857 tests, a production build, and his protocols'
  1,221 facts with none different.
- **E decisions all settled** (2026-12-13): E2, E6, E9, E10 and E11 after G, E8 and E13 last. Gate: typecheck, lint and
  204 test files / 1882 tests. Not yet checked on Evan's current protocols: the computer this was done on only had a
  version 3 file, so run the old-against-new comparison below where they live. Cell dilutions change "Total needed" on
  purpose; nothing else should differ.
- **Next:** section I below, step 6 (vehicle). Steps 1-4 are built and pushed, with the legend reworked (I4b), a
  review of all of it fixed (I4c) and the well editor, units, hover and plate labels reworked from Evan's use (I4d),
  all 2026-12-15; step 5 (drugs diluted together or separately, one tube for a drug at one amount, tubes drawn to fit)
  built and pushed 2026-12-18, protocol file v24. Then the export.
- **Checking his protocols:** they stay on his computer (`Documents/Professional/Workbench`), never in the repo. A
  scratch test in `client/src/domains/workbench/scratch` opens each one in place and writes every board name with its
  answer, every series point and every Values cell to a JSON outside the repo. Run it before and after a change, compare
  the two files, then delete the scratch folder. The same works for how each step reads (`splitProse`,
  `flowDiagramModel`) and for what `guessMaterial` makes of every listed spelling.
- **Looking at a card without the dev server:** build a throwaway page with Vite to a temp folder and screenshot it with
  `firefox --headless --screenshot`, with animation switched off.
- **Worktree gotchas:** quote the whole junction command (`cmd //c "mklink /J …"`; unquoted, Git Bash rewrites `/J`).
  To unlink one, use PowerShell's `[IO.Directory]::Delete($path, $false)`; `rmdir` through Git Bash loses its quotes.
  `tsc` in a worktree reads the main checkout's shared-schemas through `node_modules`, so a schema change needs a
  temporary tsconfig whose path points at `../packages/shared-schemas/src/index.ts`.
- **Agents can only write inside their own worktree.** One handed a C task "to build in the integration worktree"
  mirrored it into its own instead; copy its files over after a tree diff (`diff -rq --strip-trailing-cr`, the two
  checkouts differ in line endings).
- **How each group is done** (the process Evan approved, "verify before doing anything"):
  1. Split the group into 4–5 slices, one agent per slice, each in its own git worktree. A worktree starts on `main`
     (no workbench code): reset it to the `feature/workbench` tip first. Link the packages with junctions
     (`mklink /J` for `node_modules`, `client\node_modules`, `packages\shared-schemas\node_modules`) and `rmdir` them
     before removing the worktree; never delete them recursively (that deletes the real packages).
  2. Each agent writes a regression test that fails on the current code, fixes it, shows the test passing, then runs
     the gate (`npx vitest run src/domains/workbench`, `npx tsc --noEmit`, `npx eslint src/domains/workbench`). An item
     that needs a design call is reproduced and comes back as options, not built.
  3. Read every diff against AGENTS.md, then combine all patches in one extra worktree and run the gate there. Files
     touched by several agents need a look even when they merge cleanly.
  4. Show Evan the results and apply to the main tree only after his yes; run the gate again.
  5. Ask decisions one at a time, short, in on-screen words. New on-screen wording and new code names need his OK.
  6. Commit (one long house-style line via a bash heredoc, no co-author) and push only when he says.
- **Already done by A/B, skip later:** in G, the `toPrecision(3)` writer (now one `shortNumber`), `isWordCharacter`,
  "Name = formula" parsing, and the flow volume lookup are each one copy now; `tablePeers` and
  `WorkbenchMaterialUndoRow` are gone (A8).

Paths: `wb/` = `client/src/domains/workbench/`, `schemas/` = `packages/shared-schemas/src/workbench/`.
**Checked** = confirmed in the code by the coordinator. **Reproduced** = the reviewer proved it with a scratch test
outside the repo. **Read** = found by reading the code.

**Clean everywhere:** no protocol or lab-memory text reaches the server, logs or a third party (all 12 agree); no
comments except `PITFALL:` lines; no default exports, `any`, or `console`; layers import the right way; the version
guard and its message work; undo snapshots the whole protocol; every schema field survives save and reopen apart from
the items below.

## A. Breaks the file or silently loses or changes data

**Status (2026-12-10): group A complete, committed `4e2b6480`** (new code names approved by Evan). 19 fixed. Each was reproduced by a failing test, fixed in an isolated copy, then brought over;
the gate is green (113 files / 909 tests). Fixed: A1–A6, A9–A15, A17–A19, A21–A24. A8: Evan dropped the cards' own
Undo rows (Materials and Values); Ctrl+Z is the one undo. A7: left as is (nothing is in production; files will be
single-version once the workbench settles). A16: removing a step takes its sub-steps (a section's Remove still takes
only the heading). A20: a material other cards point at (or with its own recipe or parts) can't go into a list;
the lists are greyed in "Move to…" with "In use elsewhere, so it can't go into a list" (materialIdsInUse). A1
leftover: opening the plate's right-click menu closes the well editor first. Also open: paste from the right-click menu
while the well editor is open can still rename (close the editor when the menu opens?).

- **A1** Paste, cut+paste, Move and Ctrl+Z in the plate map rename materials. `useWellEditSession.ts:26-37` saves the
  selected wells' names on every selection change, even with the editor closed, and the next change treats any
  difference as a rename. Fix: only while the editor is open. _Checked, reproduced._
- **A2** Renaming a material and then pressing Tab or clicking another cell loses the new name.
  `WorkbenchMaterialNameEditor.tsx:37-55` saves only on blur, Enter or Escape; `WorkbenchMaterialEditableCell.tsx:43-63`
  switches cells without a blur. Since 9b8e7b44. Fix: save on unmount. _Checked, reproduced._
- **A3** Retyping a donor's or lot's name blanks it on the plate. `WorkbenchMaterialInstanceTable.tsx:311-314` saves per
  keystroke; at "" the plate link follows to "" and is dropped (`renameFollowing.ts:41,84-87`, `plateLinks.ts:90-92`).
  Fix: save on blur/Enter; ignore blank names when linking. _Reproduced._
- **A4** A note quoting a value whose name is then cleared saves a file that can't be reopened.
  `utils/formulas/referenceLinks.ts:46-52` copies the blank name; the schema needs at least one letter
  (`schemas/protocolFileSchemas.ts:295`). Steps get `{|id}` the same way. Fix: keep the last name. _Checked, reproduced._
- **A5** A `%` after `|` in braces throws (`utils/formulas/nameReferences.ts:22-26`, decodeURIComponent). Typing
  "{PBS | 2% FBS}" in a step loses the text; a file holding it won't open ("URI malformed"). Fix: decode only the four
  escapes the app writes. _Reproduced by two reviewers._
- **A6** Coming back to the Workbench page re-loads the crash-recovery copy (`hooks/useProtocolFileActions.ts:44-49,63-66`).
  It wipes undo, resets to page 1, and the pending 250 ms write is cancelled, so the last edit is lost. Fix: restore once
  per page load; finish the pending write on leave. _Checked._
- **A7** After a file version bump, the unsaved recovery copy can't be opened and is overwritten within 250 ms
  (`useProtocolFileActions.ts:17-29,51-62`). Fix: keep it under its own key and offer it as a download. _Read._
- **A8** The cards' own 8-second "Undo" plus Ctrl+Z puts an item back twice with the same id, which is saved to the file.
  Materials `useMaterialRemoval.ts:34-38,88-101`; Values `WorkbenchValuesPanel.tsx:383-398`, `valueEdits.ts:283-299`.
  See decision E4. _Reproduced by two reviewers._
- **A9** Pasting wells whose line, value or stain was removed since copying leaves invisible "filled" wells, saved for
  good (`utils/plateMap/wellSelection.ts:10-15,64-92`, `useWellKeyboard.ts:110-139`; `schemas/plateMapValues.ts:177-202`
  never prunes them). Fix: copy by content and relink on paste; prune broken entries. _Reproduced by two reviewers._
- **A10** After shrinking the labware, the selection keeps wells that no longer exist; Enter opens the editor off screen
  and typing writes wells that don't exist (`useWellSelection.ts:42`). Fix: drop keys not on the sheet. _Read._
- **A11** Space or any letter on the plate's row/column header buttons erases the first line in every selected well, with
  no confirmation; Enter on a header opens the editor instead of selecting (`useWellKeyboard.ts:191-225`,
  `WorkbenchPlateTable.tsx:239-283`). Fix: only arrows when the key isn't on the grid itself. _Read._
- **A12** Clearing a plate amount, dilution top or dil. factor in a Values cell removes the cell mid-typing; the wells keep
  an empty amount (`WorkbenchValuesPanel.tsx:465-468`). A unit change to another kind moves the cell. Fix: commit on
  blur/Enter. _Reproduced._
- **A13** A donor/prep pick whose material or instance is removed or set aside re-links to another material's instance
  with the same name, and restoring doesn't undo it (`renameFollowing.ts:60-74,92-95`, `workbenchStore.ts:12,66-71`,
  `plateLinks.ts:246-249,283`). Example: Lenti-GFP and Lenti-mCherry both have "Prep 1". Typed text links every
  same-named instance. _Reproduced._
- **A14** Copying or cutting a quote inside a note drops its link and wipes the note's undo; a pasted empty quote makes
  the file unopenable (`utils/notes/noteSchema.ts:32-38`, `WorkbenchNoteEditor.tsx:192-206`). _Checked, reproduced._
- **A15** Tab can push a nested list past three levels; the structure changes after save and reopen
  (`utils/notes/noteListKeys.ts:20-24`). _Reproduced._
- **A16** Removing a procedure step leaves its sub-steps under the step before (`WorkbenchStepRowControls.tsx:64`). _Checked._
- **A17** Loading a lab-memory file replaces this browser's remembered fields and instances instead of merging
  (`utils/materials/materialMemory.ts:56-69`). _Read._
- **A18** A full browser storage makes lab-memory actions throw mid-edit (`stores/materialMemoryStore.ts:36-78`); the
  recovery copy fails silently and leaves an old copy that A6 then restores (`ProtocolFileService.ts:138-144`). _Read._
- **A19** Pasting from Google Docs makes a note all bold and loses the real bold and italic; a pasted numbered list's
  starting number isn't saved (`noteSchema.ts:42-49`). _Reproduced._
- **A20** "Move to… a material's list" deletes the item's id, so flow markers, recipes, series and Values/Calculations
  rows show "removed"; kit parts keep a stale link (`utils/materials/materialInstances.ts:271-294`). _Read._
- **A21** A stray `{` in step text hides the user's words inside a quote chip: three readers disagree
  (`utils/steps/stepTemplate.ts:19-20`, `stepReadings.ts:130,136` vs `nameReferences.ts:10`). _Reproduced by two reviewers._
- **A22** Ctrl+S saves before fields that finish on leave have finished (material cell, Values cells)
  (`useProtocolFileActions.ts:125-132`, `hooks/useFocusLeave.ts:10`). _Read._
- **A23** Ctrl+Z while the calculation editor is open: the editor keeps the undone text and writes it back on the next
  keystroke (`WorkbenchCalculationEditor.tsx`). _Read._
- **A24** The just-saved state can drop out of undo (typing within 1 s of a save merges into the step before)
  (`stores/workbenchStore.ts:158`). _Read._

## B. Wrong numbers

**Status (2026-12-11): group B complete, committed `6566b076`.** All 27 fixed. Verified the same way as A, then combined in one copy and gated
(118 files / 987 tests). Evan's wording: "The dilution factor has to be greater than 1.", "The stock concentration is
lower than the top dilution." (the card's longer warning matches, keeping the concentrations), "The stock concentration
is below the plating concentration", "Makes enough for 2 replicates, but the plate has 3 per point.", "The ratio needs
to be greater than 0", "No laser on the Sartorius iQue excites BUV395". B9 (option 1): an antibody's vol./well is
keyed by antibody + step, so every panel shares it; an antibody stained at two steps gets the step in its name
("Intracellular CD3 BV421 vol./well"); a clashing mix shows "Another mix is also named …" on make, pull and buffer.
B11: typing an antibody already on the panel adds nothing and says "CD3 BV421 is already in this panel" beside the box
while it's typed (shared amber style with Materials' "is already listed"). Dilution and Flow cytometry volume lines
show µL under 1 mL and mL from 1 mL up, never scientific notation; a line that isn't a volume is flagged ("…, not a
volume"). The plate legend lists every line's names with that line's own count (the board keeps the total). A Values
column whose numbers come from several places (none typed) gets the plain heading with no icon. New code names
approved. Scientific notation (Evan: only where it makes sense) is now used only for counts of cells and particles
(cells, cells/mL, TU/mL, IU/mL, PFU/mL, beads/mL, particles/mL) from 10,000 up or under 0.001; every other number is
written plainly (volumes, masses, concentrations, ×g, rpm, %, fold, dilution factors, unit-less numbers), and tiny
numbers no longer slip into JavaScript's "1e-7" form. The three copies of the 3-figure number writer are one
(`shortNumber` in quantities.ts).

- **B1** Material names starting with a digit, or holding × · ÷ −, break the workbench's own formulas (dilutions,
  recipes, cell math, MOI, flow mixes). `utils/formulas/formulaParser.ts:56-61,86-117` reads numbers before names and
  rewrites × inside names. 7-AAD, 2-ME, 5-FU, 4-1BB, 10× PBS: 17 of 18 sample answers fail. _Checked, reproduced._
- **B2** A Values entry named like a series number ("Drug X dil. factor") silently replaces it in the prep: the card shows
  1:3, transfers are worked out for 1:10 (`utils/dilutions/dilutionCalculations.ts:237-238,279-282`). Fix: show the
  "Rename" problem. _Checked, reproduced._
- **B3** A top typed "1,000" is read as 1 on the card and plate while the stock is worked out for 1000; wells show
  "0.1,000 nM" (`utils/plateMap/plateSeries.ts:83-92,146-157`). ".5" and "1e5" aren't read in typed amounts
  (`utils/units/textAmounts.ts:75`); "1,000" in a formula errors or splits into two arguments (`formulaParser.ts:118`).
  Fix: one number reader. _Checked, reproduced._
- **B4** A stock saved with Materials' default unit is reported as "has no unit" (`utils/dilutions/dilutionStock.ts:25-28,95`,
  `dilutionCalculations.ts:159`). _Reproduced._
- **B5** A U/mL series from a U/mL stock: "U/mL cannot become U/mL" (`dilutionStock.ts:38-42`). _Reproduced._
- **B6** The stock prompt keeps its old text when it turns into the molecular-weight prompt, giving a stock volume 1000×
  too small with no error (`WorkbenchDilutionStockField.tsx:21-22`, `WorkbenchDilutionSeriesSection.tsx:160-162`,
  `dilutionStock.ts:102`, `dilutionPrep.ts:117-118`). _Reproduced._
- **B7** Impossible preps become negative or too-small numbers on the board and in Materials: dil. factor ≤ 1, stock
  weaker than the top, diluent total missing the top tube, cell stock weaker than plating (`dilutionCalculations.ts:214-226`,
  `dilutionPrep.ts:217-223`, `cellCalculations.ts:269-275`). _Reproduced._
- **B8** Flow: a step holding only reagents (Fc block, viability dye) ignores its own "Staining vol./well"
  (`utils/terms/savedTerms.ts:38-40`). _Checked, reproduced._
- **B9** Flow: generated names are shared across panels, so a second panel using the same antibody or stain names loses
  its vol./well and pull rows; one secondary for two primaries gets one dose while the buffer subtracts two
  (`flowCytometryNames.ts:80-84,279`, `WorkbenchFlowCytometryPanel.tsx:84`). _Reproduced._
- **B10** Flow: a Staining vol./well set as a calculation shows "Per well —" (`flowCytometryMixSheet.ts:131-141` vs
  `flowCytometryNames.ts:97-105`). _Reproduced._
- **B11** Flow: typing an antibody that's already on the panel adds it twice (`useFlowCytometryActions.ts:132-145`). _Read._
- **B12** Well counts are too low when one name sits on two lines (responder/stimulator layouts)
  (`utils/plateMap/plateMapNames.ts:124-150`). _Reproduced._
- **B13** Wells emptied from the editor, Dilutions, Values or by paste keep their stain, so mix volumes count them
  (`utils/plateMap/stainLayout.ts:205-215`). _Read._
- **B14** "1 h 30 min" counts as 1 h in the flow diagram and its totals (`utils/flowDiagram/stepWaits.ts:69`). _Reproduced._
- **B15** A board name that equals a unit word ("Cells") is linked inside a number, so "1e6 cells × Wells" fails
  (`formulaScopes.ts:98-149`). _Reproduced._
- **B16** Renaming in the calculation editor can move it under a material and double the prefix ("PBMC PBMC to"); the
  section's add box does the same (`WorkbenchCalculationEditor.tsx:168-171`, `calculationEdits.ts:25-33,56-65`,
  `WorkbenchCalculationsPanel.tsx:216-221`). _Reproduced._
- **B17** "Add 'X' as a value" doesn't fix a material's calculation; clicking again makes a duplicate
  (`WorkbenchCalculationsPanel.tsx:435-439`, `referenceLinks.ts:174-177`). _Reproduced._
- **B18** Workings find a number by name while the formula used the id: one number shown, another edited
  (`WorkbenchCalculationWorkingTerm.tsx:52`, `WorkbenchCalculationWorkingChain.tsx:46-49`). _Read._
- **B19** Column fill into a fixed-unit field drops the typed unit: 500 µL becomes 500 mL (`valueFill.ts:72-74`,
  `WorkbenchValueColumnFillCell.tsx:199-208`, `valueEdits.ts:217-220`). _Read._
- **B20** Plate counts land on the first Plate material, not the one named like the map (`valueTable.ts:309-322`). _Reproduced._
- **B21** `round()` has no float tolerance: round(0.35, 0.1) = 0.3 (`boardCalculation.ts:154`). _Read._
- **B22** Typed Points/Replicates accept 2.5, or 1e7 (which freezes the tab); replicates below the plate's count give a
  short prep with no warning (`seriesNumbers.ts:219-222`, `dilutionPrep.ts:279`). _Read._
- **B23** A fluor that no laser on the cytometer can excite gets no warning (`markerPlacement.ts:69`). _Reproduced._
- **B24** The recipe warning compares numbers across units, giving a false "makes 2×" (`materialRecipeCalculations.ts:215-233`). _Read._
- **B25** A working says "rounded" when nothing was rounded (`WorkbenchCalculationWorkingRow.tsx:360`). _Read._
- **B26** Ratio answers can read "1:Infinity" or "1:-0.5" (`quantities.ts:196-201`). _Read._
- **B27** A Values column mixing sources is treated as typed: its heading offers a rename that does nothing
  (`valueTable.ts:410`). _Reproduced._

## C. Recognizing materials

**Status (2026-12-11): group C complete, committed.** All 21 fixed, plus C22–C24 found along the way, each with a test that failed first, combined in
one copy and gated, then applied. Evan's calls: C18 a pasted table with no name column takes the name from any heading
holding "name", "description", "product" or "item" (unless the rest names another column: "Vendor name" is the vendor),
else from the first unrecognised column with letters, never from Qty or Price; C4 plain "Helios" stays the instrument,
and clone 22F6 (the first clone listed for both human and mouse) makes "Helios 22F6" the antibody; C9 every place that
makes a material from a name looks it up in the reference lists while the name is on screen (only the typing box does,
not every row's dropdown), and brings your own fluors into the file; C11 a typed RRID, CAS number, catalog or conjugate
gives that one material the field when its type has none. Also fixed while combining: the development error log printed
typed names from failed lookups (it now logs only the query's first key part), and the unsorted group key moved into
`materialCatalog.ts` to break an import loop. New names approved: `materialFromName`, `materialCreator`,
`materialFieldByKey`, `useMaterialKnowledge`, `reactsWith`, `WorkbenchMaterialSelector` (was `WorkbenchMaterialPick`),
`WorkbenchMaterialSelectorField`, `isInstanceSelector`. Found during C and fixed in the same pass (a selection
antibiotic now ranks last beside solvents, as the marker of whatever it's named with; "N/A", "none" and "—" are never a
lot, internal ID or source ID):

- **C22** An RRID with a second colon is cut short: "C57BL/6J mice RRID:IMSR*JAX:000664" reads RRID "IMSR_JAX" and
  leaves ":000664" in the name. \_Reproduced.*
- **C23** "pLKO.1 puro" is filed as an antibiotic. _Reproduced._
- **C24** A lot typed "N/A" is remembered as a lot named "N/A", and typing "N/A" again on that material fills that
  entry's details. _Read._

- **C1** A vendor followed by a word with a digit takes that word as the catalog number: "BioLegend CD4 BV421" is named
  "BV421"; "Abcam CD8" is added with no name (`materialGuesser.ts:384,436-453`; `useMaterialAdding.ts:154-169`). _Reproduced._
- **C2** A last word with 5+ digits becomes the catalog even when it's a known clone (145-2C11, H57-597)
  (`materialGuesser.ts:387,396-404`). _Reproduced._
- **C3** R&D and Sigma catalog shapes swallow protein names (CXCL12, IL6) (`materialGuesser.ts:456-472`). _Reproduced._
- **C4** "Helios" always files as an instrument; the target never matches (`materialLexicon.ts:588` vs `:618`). _Reproduced._
- **C5** Paste drops a conjugate column whose text appears inside the name ("Perforin / PE") (`pastedMaterials.ts:85-87`). _Reproduced._
- **C6** A paste without headers collapses empty cells, shifting columns (`pastedMaterials.ts:123`). _Reproduced._
- **C7** Paste review applies the picked type after building the item, losing conjugate or clone; single add does it
  first (`materialReview.ts:68-74` vs `useMaterialAdding.ts:73-75`). _Reproduced._
- **C8** Catch-all table headings ("Chemicals") stop the reference lists from refining the type
  (`materialGuesser.ts:1281-1286,1319,1518`). _Reproduced._
- **C9** Reference lists only help the Materials add bar and paste; nine other places that create a material from a name
  skip them ("HeLa" started from Dilutions stays unsorted). The same recipe is copied nine times. _Read._
- **C10** A mixture's recipe is written under the wrong key and never fills (`materialGuesser.ts:1226`). _Reproduced._
- **C11** Guessed RRID, CAS, catalog or conjugate are silently dropped for types without that field
  (`materialItems.ts:264-275`). _Reproduced._
- **C12** One failed list download disables every list until reload; the empty answer is cached as a success for a day
  (`referenceLists.worker.ts:73-79,141`). _Read._
- **C13** The lookup worker has no error or database-upgrade handling, so lookups can hang forever
  (`referenceLists.worker.ts:62-71`, `ReferenceListService.ts:19-29`). _Read._
- **C14** Name lookups are saved to the app's localStorage cache for up to a day, and pause when the browser reports
  offline (`hooks/useReferenceMatches.ts:23-29`; `app/cache/queryClient.ts:240-249`). Fix: add `referenceLists` to the
  do-not-persist list and set `networkMode: 'always'`. _Checked; four reviewers._
- **C15** Remembered instance values copy "N/A" placeholders (`materialItems.ts:231-242`). _Reproduced._
- **C16** Vendor suggestions never show for Source (keyed `vendor`) (`materialSuggestions.ts:8-11`). _Read._
- **C17** Cellosaurus details are filled by name even when the typed RRID points elsewhere (`referenceGuess.ts:114-131`). _Read._
- **C18** Paste edge cases: quoted cells with line breaks, single-cell lines after a header, a header without a name
  column (`pastedMaterials.ts:60-61,102,123`). _Read._
- **C19** Kit parts' remembered fluors aren't copied into the file (`useMaterialAdding.ts:132-136`). _Read._
- **C20** A custom group named with "|" makes its materials vanish (`materialSelectOptions.ts:17-23`). _Read._
- **C21** Plate-name offers ignore word boundaries (IL-2 hides IL-21, PBS hides DPBS) (`plateNameOffers.ts:28-30,49`). _Read._

## D. Things that don't follow each other across cards

**Status (2026-12-12): group D complete, committed.** All 25 fixed, plus E7 and an ids fix, each with a test that
failed first (pure moves aside). Evan's calls: D3 a typed or pasted name that's set aside is brought back everywhere (a
kit with its parts; what was typed fills only empty fields), and a listed name typed with an amount ("Drug X 1 mM") uses
the listed one; D5 a kit covers its parts (only the kit is marked); D9 one writer for answers (the chosen unit, "/well"
or "/tube" for per-well names, typed numbers included, "?" when it can't be put in its unit); D10 the flow diagram marks
set-aside and removed names like Procedure; D11 + E7 file v22: the open plate tab is saved by id (`activeTabId`), and
`amountNames`, `materialSections`, `expandedHeight` and the `fitsContent` flag are gone; D13 and meanwhile-only
sections draw their steps as boxes in their own frame; D14 a section counts its numbered steps; D15 a second value for a
column gets its own column, and Values refuses a name already used; D16 titer and cells per vial show on the lot's or
donor's row in Values; D17 colour clashes are checked per Flow cytometry panel, with the separate-tubes tip on every
clash; D18 a step dropdown beside each reagent, and 'Edit "<fluor>"…' in the conjugate dropdown; D20 orchid `#d07edb`
replaces the fill orange and joins the colour picker; D22 the top is labelled by its unit, else "Top conc.". Ids always
hold a letter now, since JavaScript lists all-digit keys first. Found during D and fixed in the same pass (a blank number
steps aside for a filled one of the same name, until it's filled in; clearing a plate map's title numbers it apart from
its twins; every listed material is checked for colour clashes, kit parts included; the grey "Round to" hint reads
calculations and other units, where 0.002 mL used to read "0.002" beside µL):

- **D26** A Materials field that's shown but blank still outranks the plate's number, so the math says "has no number yet"
  while the plate has one. _Noticed while building D15._
- **D27** Clearing two plate maps' titles by hand can still leave both with the same automatic title. _Noticed (D21)._
- **D28** Conflict marks on kit part rows can never show: kit parts are left out before the clash check. _Read._
- **D29** Materials' Staining mixes section writes a set-aside buffer as "(set aside)", a third wording for one state. _Read._
- **D30** If "Round to" in Assay setup is a calculation, each dilution's grey hint shows the default, not its answer. _Read._

- **D1** Name matching treats hyphens and Greek or accented letters as word breaks: "Serum-free media" links to Serum and
  counts as Serum wells, renaming Serum gives "FBS-free media", "TNFα" links to TNF (`plateLinks.ts:27-28,220-221`,
  `renameFollowing.ts:33-46`). _Reproduced by two reviewers._
- **D2** Usage counts miss uses. Series quotes aren't counted, so Values calls a used value "unused". Materials "Used in"
  skips secondaries, stain reagents, buffers and Values rows. "Still in" on set aside counts only steps, calculations and
  notes (`nameUsage.ts:15-64`, `WorkbenchMaterialRow.tsx:165-172`, `WorkbenchMaterialSetAsideSection.tsx:104-114`).
  Fix: one shared usage summary.
- **D3** A set-aside material with the same name is handled three ways: the add bar restores it without its kit parts,
  paste merges into the hidden item, and the other create paths make a duplicate (`useMaterialAdding.ts:158-165`,
  `materialReview.ts:194-208`, `materialLookup.ts:168-188`).
- **D4** A set-aside antibody shows as "removed from Materials" in Flow cytometry (`WorkbenchFlowCytometryPanel.tsx:69`).
- **D5** Setting a kit aside also takes parts already set aside on their own; a kit changed to another type keeps its
  parts linked (`useMaterialRemoval.ts:40-44,61-65,104-115`, `materialKits.ts:11,19-20`).
- **D6** Board and Values disagree on whether a hidden Materials field is still a value (`valueEdits.ts:43-63` vs
  `boardNames.ts:54-58`). _Reproduced._
- **D7** Series left behind when a plate map is removed or wells are cleared: typed-value series are invisible but saved;
  others show as "Unnamed treatment" and their names leave the board (`plateMapEdits.ts:63-69`, `dilutionRuns.ts:85-107`,
  `seriesEdits.ts:282-317`). _Three reviewers._
- **D8** Step quotes are written by name and linked later; Notes link at pick time. Names holding "|" are misread and
  names holding braces can't be quoted in steps (`stepEditorContent.ts:117,156`, `stepReadings.ts:348-356`).
- **D9** A calculation's answer is worded four ways ("50 µL" vs "50 µL/well"; "?" vs "1.00E+6 cells")
  (`WorkbenchCalculationRow.tsx:29`, `nameDisplay.ts:54`, `WorkbenchCalculationWorkingRow.tsx:357`). The export needs one.
- **D10** Removed or set-aside quotes lose their marking outside Procedure (`stepTemplate.ts:70`, used by the flow diagram).
- **D11** The open plate tab is saved as a position, so adding, removing or duplicating a plate changes what this and
  other cards show (`plateMapTabs.ts:43-46`, `useLabwareChanges.ts:54-62`). _Two reviewers._ Needs a file version bump.
- **D12** Moving or pasting steps creates sub-steps with no parent; numbering, labels and the flow diagram each treat them
  differently (`stepOrder.ts:94-123`, `stepNumbering.ts:31,52`, `flowDiagramModel.ts:204-208`). _Reproduced._
- **D13** A section made only of waits disappears from the flow diagram (`flowDiagramModel.ts:161-167,236`). _Reproduced._
- **D14** Readings name sub-steps by bare letter ("step a") while usage says "1a, 2a" (`stepReadings.ts:228`); section
  step counts differ between Procedure and the flow diagram.
- **D15** Values: suggestions offer values already on the row (clicking adds a hidden item); two cells in one column on
  one row hide each other (`WorkbenchValuesPanel.tsx:414-426`, `WorkbenchValueTableRow.tsx:286`). _Reproduced._
- **D16** Changing a unit from a Calculations working does nothing for Materials and instance numbers; instance titer and
  cells per vial can't be reached from Values (`valueSources.ts:54-93,125-133`).
- **D17** Two antibodies sharing a color are grouped by the free-text Panel field, not by Flow cytometry panels, so
  conflicts are reported that aren't real (`conjugateConflicts.ts:15,25`).
- **D18** Flow: the step an added reagent goes into can't be chosen (Fc block on "Unstained" lands under Viability); a
  fluor added to the file can't be corrected.
- **D19** Calculation tables drop warnings that groups show (`calculationSections.ts:190`).
- **D20** Plate colors collide (a cleared donor's color is reused; two palettes share a color); one plate's color line
  stops another plate getting colors (`schemas/plateMapValues.ts:5-24,63-75,222-242`). _Reproduced._
- **D21** Two plate maps can end up with the same automatic title; the second's names are ignored (`plateMapEdits.ts:30-52`).
- **D22** The well editor's dilution form names the top differently from Dilutions ("Top amount" vs "Top conc.");
  Dilutions marks a top that names a value as invalid (`WorkbenchWellSeriesForm.tsx:124,267`,
  `WorkbenchDilutionSeriesRow.tsx:287-296`).
- **D23** Lab memory learns materials only while a Materials card is on screen (`WorkbenchMaterialsPanel.tsx:328-332`).
- **D24** Two "make sure a card exists" helpers place the new card differently (`createCard.ts:124-142` vs
  `valueEdits.ts:171-174`).
- **D25** MOI quietly reuses a same-named value where dilutions and cell math show a "Rename" problem
  (`moiCalculations.ts:137-175`). Needs a check.

## E. Decisions

- **E1** ~~Logging out leaves the open protocol and lab memory for whoever logs in next~~ Settled with F: both are kept
  per account and let go at logout, and Settings > Security has "Clear this computer".
- **E2** ~~The Chromium-only open/save path (file picker, recent files, Save vs Save as) never runs in Firefox. Remove
  it?~~ Settled 2026-12-13: kept, because most labs use Chrome or Edge. Evan still has to try it once in Edge.
- **E3** ~~One recovery slot is shared by every browser tab~~ Settled with F: each tab keeps its own copy, and a new tab
  takes the newest one a closed tab left.
- **E4** ~~The cards' own 8-second "Undo" beside Ctrl+Z~~ Settled in A8: dropped, Ctrl+Z is the one undo.
- **E5** ~~Lab memory in the browser has upgrade code~~ Settled with G: removed. Memory kept per account has only ever
  been version 6, so it could never run. The next version bump has to decide what happens to memory already saved.
- **E6** ~~Custom Materials columns are remembered across protocols~~ Settled and built 2026-12-13: a column you made is
  offered in the next protocol but shows only when picked or pinned, and starts empty; the same in Donors, Lots and the
  other lists. Fields the app knows are still remembered with their values.
- **E7** ~~Saved fields nothing writes any more~~ Settled with D11: dropped in file v22.
- **E8** ~~Removed things leave their ids in the file. The export needs a rule for them~~ Settled 2026-12-13, to build
  with the export: it prints the name marked as removed, the way Procedure shows it, and lists every leftover mention
  before exporting, to fix or export anyway.
- **E9** ~~Cell and E:T (8:1) series show on the Dilutions card and ask for a stock~~ Settled and built 2026-12-13:
  Evan dilutes cells serially from the count. Dilutions takes the live cell conc. as the stock (beads keep the stock on
  their material), works out the plating conc. from cells/well ÷ vol./well, and needs no total well vol. or working
  strength. A ratio reads the target cells/well from the same wells and says when they are missing, differ, or need
  picking. Cells to prepare counts what the top tube needs, not only the wells; wells at one number beside a dilution
  are prepared apart ("for the other wells"). A donor, lot or other specific one also follows the vol./well and extra set
  on its material.
- **E10** ~~Notes don't take names from the name tray (only `{`)~~ Settled and built 2026-12-13: a name clicked in or
  dragged from the insert list lands in the note as a live value, as in a step. "+ Insert a value" sits at the right of
  the format bar while the note is being written, the list follows the line with the caret, and it leaves out Common
  steps.
- **E11** ~~If the Notes editor fails to load (say after a deploy), the whole workbench shows the error screen~~ Settled
  and built 2026-12-13: every card catches its own failure (`WorkbenchCardErrorBoundary`), says "This card couldn't
  load" with a Reload button, and comes back by itself when an edit or undo fixes it. Found on the way: the automatic
  reload after a failed load forgot it had run as soon as the app started, so a lasting failure reloaded the page over
  and over. It now reloads at most once in five minutes, and never without a connection.
- **E12** ~~`WorkbenchCardPendingPanel.tsx` can never show~~ Settled with G: deleted.
- **E13** ~~Client-only helpers live in shared-schemas (plate palettes, Greek letters, material key). Move them?~~
  Settled 2026-12-13: they stay.

## F. Keyboard, focus and small on-screen glitches

**Status (2026-12-13): group F complete, committed, with E1 and E3.** All 41 were checked first: F25 isn't real in
Firefox, F15 was mostly fixed by group A, and the rest are fixed, each with a test that failed first. F42–F61, noticed
along the way, are fixed too. Evan's calls: a lone x between two things in a formula reads as × and becomes × when the
box is left; Escape closes the well editor's open part first (list, colours, dilution form), then the editor; "Clear
this computer" sits in Settings > Security, not the header menu; when the browser has no room for the copy of unsaved
work, the inventory's offline copy is cleared to make some, and if that isn't enough the workbench warns once. Two tabs
of one account now share what lab memory learns. Nothing saved under the old browser keys is read (Evan: all test data).

### Settled after F

Evan's answers (2026-12-13), all built:

- **The keyboard stays with the thing you just worked on.** Enter or Escape stays on the cell; "Move to…" lands on the
  value or material in its new place; removing lands on the next item, else the one before, else what the list hangs
  from. Never in a text box, where Ctrl+Z wouldn't undo the removal. One hook on the page does it for every card.
- **Arrow keys** move between closed cells in Values and Materials, across sections and kit parts. Enter opens a cell;
  an open cell keeps its arrows.
- **A kit part's lots** show under the part like any material's, and "Move to…" offers them. A part with its own lots no
  longer shows the kit's.
- **Set once, matches everywhere.** A drug's top, dil. factor, points and replicates already in Values come filled in on
  its dilution, unit included, whichever was made first, and either place edits both. The same numbers with no drug in
  their name sit in Assay setup and fill, faded, every dilution without its own. General points and replicates go ahead
  of the plate's count. A second dilution of the same drug starts empty.
- **Name:** the shared rename box is `WorkbenchNameField` in `board/` (fields are named for what they hold, as in the
  rest of the app; no component is named "Inline").
- **Kept as built:** arrow keys stepping from tubes to flasks; pasted lines joining one step; long wait labels wrapping;
  the "i" beside card titles; "Fc block to pull"; Enter opening a step in the flow diagram; Tab stopping on units and ×s;
  logging out in every tab.
- **For G:** `useMaterialMemoryStore` becomes `useLabMemoryStore`, matching the screen, the file and the types.

Found and fixed:

- **F62** A top named in Values used the unit left on the dilution instead of the value's own: 300 nM could read as
  1:300, and the stock showed "?".
- **F63** An MOI named in Values left a problem row in Dilutions, and a 300 nM top on a dilution once set to MOI hid it.
  Same cause as F62.
- **F64–F66** Focus after Enter in a labware count, "Clear date" by keyboard, Escape in the Supplies and Reagents scan
  menus.
- **F67** "Buffer only Surface mix buffer to pull": the number is right and the wording stays.
- **F68** A reagent named exactly "Buffer" hid the mix's own buffer ("Not worked out yet"). The mix's line is then
  "buffer to add".
- **F69** A material with lots that became a kit part lost its lots from view.
- **F70** Enter at the end of a step left the keyboard nowhere.

Left as is: a virus or cell dilution with no unit picked still shows a general 300 nM faded; a lot's dilution reads Assay
setup, not its drug's row; a half-width Materials card with long names leaves about 40 px between its fixed columns.

### The list

**Plate map**

- **F1** Escape closes the whole well editor when it should close a dropdown.
- **F2** Focus is lost after closing the well editor.
- **F3** Other labware (tubes, flasks, dishes) can't be selected by keyboard.
- **F4** No keyboard way to open the right-click menu on wells.
- **F5** An empty plate draws an empty legend (`!used` is always false).
- **F6** Leaving a labware count box always commits, and a blank one removes that labware.
- **F7** The first arrow key selects B1 instead of A1.
- **F8** Controls sit inside the plate tab button.

**Board and notes**

- **F9** The rail's note preview adds spaces around bold words.
- **F10** Clicking a legend swatch with a field focused inserts the name and opens recolor.
- **F11** The name tray doesn't move when its height changes.
- **F12** A new page can repeat a name.
- **F13** The Show menu's Remove can't be reached by keyboard.
- **F14** Card title rename has its own look and needs a double-click.
- **F15** Copying a note to plain text drops its quotes.

**Procedure and flow diagram**

- **F16** Any typed `[…]` shows as an unfilled blank.
- **F17** Pasting keeps HTML and joins lines.
- **F18** Waits on an arrow can't be opened.
- **F19** Tab in an untouched blank indents the step.
- **F20** Long wait labels may run under boxes (check).
- **F21** Blank suggestions miss upper-case choices.
- **F22** Sub-step letters run past z.

**Values, Dilutions and Calculations**

- **F23** Values: renaming a column re-creates its box each keystroke.
- **F24** Values: Tab skips the second ratio box and the unit picker.
- **F25** Values: read-only cells may not show hover text in Firefox (check).
- **F26** Dilutions: the top is rounded to 3 significant figures for later points.
- **F27** Dilutions: "1:0" shows when no factor is typed.
- **F28** Dilutions: clearing a typed-over count snaps back.
- **F29** Calculations: the edit-in-place box in a working disappears mid-edit.
- **F30** Calculations: accepting a suggestion after a hyphen repeats the start of the name.
- **F31** Calculations: leaving the formula box can drop "was removed" links.
- **F32** Calculations: an unknown word swallows everything up to the next operator ("2 x Total").

**Flow cytometry, Materials and the rest**

- **F33** Flow: a typed marker lands on the wrong detector in spectral mode.
- **F34** Flow: the secondary picker can't be left without picking.
- **F35** Flow: a stain named after its step gives "Fc block Fc block Fc block amount".
- **F36** Materials: Escape saves a rename (the list-name box cancels).
- **F37** Materials: the Pin button doesn't update.
- **F38** Materials: hiding a field in a section also changes set-aside items and kit parts in that group.
- **F39** Other: the title bar re-renders on every edit.
- **F40** Other: reopening the same file may keep a calculation editor open (check).
- **F41** Other: name suggestions re-sort ~3,000 names per keystroke.

**Found during F, fixed with it**

- **F42** Cell math and MOI read a diluted series' points after rounding (1,000,000 ÷ 3 as 333,000).
- **F43** Opening a file with the well editor open could rename a material in the new file.
- **F44** A number typed in "Fill N empty" was dropped unless Enter was pressed.
- **F45** "Paste protocol" read sub-step letters only up to h.
- **F46** The flow diagram left empty brackets ("the plate ()").
- **F47** "Move to…" in Materials listed a kit twice, and "Lots" made a kit part.
- **F48** A top naming a cell count showed its points as "123000 cells".
- **F49** A quote copied between a note and a step arrived as plain text.
- **F50** Text dragged into a step brought its formatting.
- **F51** The page tabs had a × inside the tab button.
- **F52** The tile behind the active tab didn't follow its name's width.
- **F53** The legend's colour list ignored Escape.
- **F54–F57** Focus was lost after the labware list, inline renames, "Move to…" menus and the rail's Show menu closed.
- **F58–F60** Tab skipped units and ×s in Materials and Values, and left the last value of a row for nowhere.
- **F61** No keyboard way to open a step from the flow diagram.

## G. Guideline cleanups (no change in behaviour)

Done one folder at a time after the fixes, with typecheck, lint and tests after each.

- **Dead code: done 2026-12-13.** Removed everything on the list except the two below, plus the lab memory upgrade code
  (E5), the pending card (E12) and 194 listed spellings another one already covered (materials, targets, cytokines,
  conjugates, vendors and fluors; a test now guards all but conjugates and vendors). Checked: 53,814 guesses over every listed spelling are
  the same before and after, apart from Source no longer offering both "Qiagen" and "QIAGEN"; Evan's four protocols
  give the same 1,221 names, answers, wells and Values cells.
  - The `protocolText.ts` guard was already gone (F45).
  - `savedAt` in both file formats stays (Evan): the app doesn't read it yet, but the export can say when a protocol was
    last saved.
- **Unexport: done 2026-12-13.** 81 exports in 52 files that nothing else imported, 7 of them used only by tests, which
  now go through the function the app calls; `ProtocolMaterials` was used nowhere and is gone. `KNOWN_CLONES` stays
  exported: its test is the only thing that catches a duplicate or half-filled row in the clone table.
- **One copy instead of several: done 2026-12-13.**
  - steps: the number without its dot (`bareStepNumber`)
  - plate maps: well keys are made and read in `wellKeys.ts` only; `isWellFilled` sits beside `isFilledEntry` in
    shared-schemas; painting and writing a series share `writePoints`; `SWATCH_HOVER`
  - materials: `materialsById` takes a list and lives in `materialLookup.ts` (12 copies); the "set aside" and "removed
    from Materials" wording
  - flow cytometry: `SAMPLE_PLURALS` for wells, tubes and the rest (7 copies); `stainedCount`; `REAGENT_UNITS`; the step
    colours are checked against `STAININGS`
  - quotes and notes: `TYPED_REFERENCE`; `NOTE_LISTS` and `isNoteList`
  - calculations: `CalculationItem` from shared-schemas; `MASS_CONCENTRATION`
  - tables, shared with the rest of the app: `ROW_ZEBRA`, `ROW_ZEBRA_EVEN`, `TABLE_HEADER_TEXT`
  - Already one copy thanks to A–F: "Name = formula", `isWordCharacter`, `STARTS_WITH_NUMBER`, `toPrecision(3)`,
    `APP_ROOT_ID`, "Tab at the edge", the flow volume lookup, making a material from a name.
  - steps, decided by Evan: Procedure and the flow diagram share one verb list (`stepVerbs.ts`), so Procedure now bolds
    make, leave, rest, stand, sit, culture, acquire, detach, trypsinize, neutralize and set, and the diagram heads boxes
    for adjust, develop, digest, pull, replace, sonicate and stop (plain picture for now). Times keep their place, and
    "Spin and set aside" stays one action.
  - materials, decided by Evan: the conjugates that aren't fluors have one list (`otherConjugates.ts`). The Conjugate
    dropdown now offers SULFO-TAG, other names find theirs ("peroxidase" is HRP) and take the list's spelling when the
    box is left, as fluors do. What the app recognizes in a name is unchanged.
  - cards, decided by Evan: the Note and Flow cytometry headers use `WorkbenchCardRemoveButton` directly; their two
    controls files are deleted. `shownItemTitle` and `removePermanently` serve the header, the rail and the card title.
  - Evan OK'd the new code names (2026-12-13).
- **Moves and renames: done 2026-12-13** (names OK'd by Evan).
  - `useLabMemoryStore` / `labMemoryStore.ts`, and `labMemory.ts` (was `materialMemory.ts`)
  - to `board/`: `WorkbenchIndicatorSwatch`, `indicatorSwatch.ts`, `WorkbenchNameSuggestionList` (was
    `WorkbenchPlateSuggestionList`)
  - quotes, shared by steps and notes, in `ui/components/quotes/`: `WorkbenchQuoteSuggestionList`, `WorkbenchQuoteText`,
    `quoteToneClass`, `quoteNode`; what the list offers is `utils/formulas/quoteOptions.ts` (`quoteOptions`, `QuoteOption`)
  - `valueTooltipContent` (Values), `cachedPerObject`, `WorkbenchFlowCytometryDetectorSelector`,
    `calculationSuggestions.ts`
  - name clashes: `DiluentTotals`, `renameLineValue`, `OTHER_LABWARE_FORMATS` (file schema)
  - the plate map's "clicking away" PITFALL sits beside the code it explains
  - plate tabs rename in the same box as page tabs (`WorkbenchTabNameField`, Evan's yes); while the open tab is renamed
    its highlight follows the box, and the row keeps its height
- **Stale tests: done 2026-12-13.** Plate maps in tests come from `plateMapWith` and `shownPlateMapWith`
  (`utils/plateMap/fixtures/plateMaps.ts`), so a field the file no longer has is a compile error instead of hiding behind
  a cast (15 files); the misnamed count test and `plate.series` are fixed.

## H. Plate map in use (2026-12-14)

Found by driving the real workbench in Firefox with a mouse and keyboard. All fixed, each with a test or a browser check.

- **H1** Pressing the gap between wells (10-16% of a plate) cleared the selection and started no drag. A well now takes
  presses up to the next one; a press between replicates shown as one goes to the nearest.
- **H2** A well's tooltip swallowed clicks and drags on the well above it. Tooltips on wells are click-through.
- **H3** After a press on a column or row header, typing and Enter did not reach the wells.
- **H4** A letter typed within 0.3 s of clicking one well of a selection went into all of them.
- **H5** A space or dash typed after a name already on the plate, or in Materials, was dropped ("Raji WT", "Drug A-1").
- **H6** Emptying a box removed its row and the cursor; a name typed into an added row that another line already had
  also lost the cursor.
- **H7** A name emptied and retyped landed on a new unnamed line. It stays on its line, with its name and marks.
- **H8** The well editor stayed behind when a card above it grew.
- **H9** Edits under a second apart shared one undo step wherever they were. A step now ends at a press, or at a key
  that leaves the box (`useUndoStepEnds`).
- **H10** Emptying the name of a well that has an amount and typing another renamed the material. It no longer does;
  typing straight over a name still renames it.
- **H11** The selection pulse restyled every well on every frame, selected or not. Only selected wells pulse.
- **H12** Materials are listed alphabetically in each section, and under set aside (Evan).

- **H13** One name at several amounts is tracked everywhere (Evan's mock, 2026-12-14). The rule: same cell + same
  cells/well = one tube. Calculations works out each tube and the total (`tableCell` on a calculation; a table in a wide
  card, a short list per tube in a narrow one), wells and tubes/flasks alike. Any name at several plain amounts, cells or
  not, gets a legend entry per amount, a stronger color for more of it (`plainAmounts.ts`), and a row per amount in Values
  with its wells ("at 2.00E+4"), editable there. "20,000" and "2e4" are one amount.
- **H14** A number with no unit on a cell counts as cells (`countBareNumbersAsCells`), once its box is left, so "10" can
  still become "10:1".
- **H15** Leaving a box that changes the page as it saves no longer sends the cursor elsewhere (`useFocusAfterRemoval`).

Evan's four protocols, before and after H13-H15: three identical in every name, answer and well; the density one gains its
per-density numbers.

**Open, for Evan to decide**

- Two drugs diluted together: possible as two lines, but Dilutions prepares them apart and wells print only the first.
- Vehicle: a drug's Vehicle and Stock conc. are saved, but nothing works out the vehicle in each well or a matched control.
- Legend: "Treatments" is whichever line colors the wells and "Conditions" is every other line, whatever they hold.
- Names typed into separate empty areas each start their own line, so wells show brackets instead of colors and names.
- Pasting one well onto many fills only the first; a click on replicates shown as one picks one well; the plate moves
  down when the "Every well" line appears.

## I. Drugs made together, vehicle and controls (2026-12-14)

Designed with Evan over three mocks, then built in six steps, each checked with tests and in Firefox before the next:

1. The well editor lists every line. **Built**, then narrowed to what the selected wells hold (I4d).
2. Several dilutions in one well split it side by side, each fading with its own dose; brackets, outlines and legend
   swatches shade by amount like fills. **Built.**
3. Controls: a Control field (name and color) at the top of the well editor, stored once for the protocol; the
   grey-by-name rule goes. **Built.**
4. The legend: one row per kind of well, a Controls section, headings only from names Evan gives. **Built**, then
   reworked to a block per name (I4b).
5. Drugs diluted together or separately, Evan's choice per dilution; a drug at one amount gets one tube.
6. Vehicle: the vehicle in each well, "Vehicle only" on a drug line, and its control tube in Dilutions.

**Still to build, as agreed with Evan:**

- **Step 5, cut down with Evan 2026-12-17.** The opt-in redesign of 2026-12-16 (offers, "Mix into", fills, legend
  notes, "Step with") was dropped as too much. Evan: "my workflow: I define 2 things in a well or possibly a titration.
  they appear where they need to in materials and dilutions. I then define whether or not they're diluted together or
  separately and the app still does the math based on volumes I set and how many wells there are". What is left:
  - **Together or separately, per dilution (built and pushed 2026-12-18).** Each drug is its own dilution until Evan clicks
    "Dilute together" on one, offered beside "Drug A2 is in the same wells" only when both step in exactly the same wells
    at the same points with the same dil. factor (`dilutionGroups.ts`; cells per well never join). Together = one top
    tube holding each drug's stock, one transfer down the steps: Calculations names the shared lines after both ("Drug
    A1 + Drug A2 transfer", "... top vol.", "... diluent in top" = top vol. − every stock) while each drug keeps its own
    top working conc. and stock to take, all from the first-made drug's vol./well, dil. factor, points and replicates.
    The Dilutions card shows one section: a top conc. per drug, a vial per drug, tubes split in the drugs' colors, a row
    per drug. "Dilute separately" undoes it. Saved as `togetherWith` on the later drugs' series (file v24; nothing else
    in the file changed, so Evan's four protocols only need the version bumped). Drugs saved together share their
    diluent and Round to wherever they are edited; when edits break the match the card says so ("Saved to dilute
    together with ..., but they are no longer in the same wells at the same steps / their dil. factors differ, so each
    is worked out on its own.") and works them out apart until fixed or separated. Hand-checked: 200 µL well, 50 µL/well,
    10% extra, 6 replicates, 1:3, A1 10 µM from 10 mM and A2 from 5 mM = 165 µL transfer, 495 µL top, 1.98 + 3.96 µL
    stocks, 489 µL diluent in top, 2.47 mL diluent total. His four protocols: every name, answer and well identical to
    before.
  - **A drug at one amount gets one tube (built and pushed 2026-12-18).** A plain amount in a concentration unit (not cells:
    their own cell math covers them) is a `SingleDilution` (`singleDilutions.ts`): the same drug at the same amount
    is one tube however many wells and plates, named by its amount only when the drug has several or also has a series
    ("CPI 1 µg/mL ..."). Calculations: "CPI working strength", "vol. needed" (wells × vol./well × extra), "tube vol."
    (rounded up), "working conc.", "stock to take", "diluent in tube", the diluent counted in the card diluent's total.
    The Dilutions card shows a section with vol./well and extra (the card's diluent and Round to), a vial and "One
    tube", and "Make 13.2 mL (52.8 µL stock + 13.1 mL diluent)". Hand-checked on R3 with placeholder volumes and a
    1 mg/mL stock: 240 wells, 50 µL, 10% = 13.2 mL, 52.8 µL stock. Tube volumes now print with their unit ("13.2 mL").
    Every tube in a strip is drawn to fit its volume (Evan, over a mock): his drawn 1.5 mL tube up to 1.5 mL, then the
    plate map's 15 and 50 mL conical shapes (`labwareShapes.ts`, one source) with the line at his drawing's weight
    (about 6 px, scaling with the strip) and the liquid at its true fill; microtubes keep their fill as before.
    His four protocols converted to v24 (v23 copies in `Old versions/Version 23`); old against new, only R3 gains the
    six CPI lines. More complex dilutions come later from a full protocol Evan will bring.
- **Step 6, vehicle.** The vehicle in a well is the sum over its drugs of final conc. ÷ stock conc., from the Vehicle
  and Stock conc. fields Materials already has on drugs. The Dilutions card gets "<vehicle> across the wells: Falls with
  the drug / Same in every well" (same: vehicle in the diluent, weaker dilutions topped up, so the control is the same
  mix as the diluent) and "Control matches: Top dose / Every dose" (every dose: the same pipetting as the leading
  dilution with vehicle in place of stocks, only when each well gets one addition). On a drug line in the well editor,
  "Vehicle only" (one pick covers drugs made together) puts vehicle matched to the top drug well, adding up across drugs
  (0.1% + 0.2% = 0.3%). The vehicle control tube and any vehicle diluent live in the Dilutions card. The legend shows a
  control's DMSO % ("DMSO 0.3%, as in the top drug well").
- Mocks of the agreed design are kept outside the repo (`drugs-diluted-together.html` and its sources,
  `control-wells.html`, `legend-with-without.html`); Evan's own wording above is the record.

- **I1** Every plate line is a row in the well editor, in the plate's order. A line the selected wells don't have reads
  "Not in this well" with its color, Show as and Shows faded; typing on it puts it on the wells, × leaves the row in
  place, and renaming it renames the line. The new-line box is on top whether empty wells are opened with Enter or typed
  on (`EditorOpening.freshLineId`). A name another line already has takes the cursor to that line's own row instead of
  moving the line (Evan), and so does renaming onto another line's name. The boxes line up on every row.
- **I2** Every Fill line and every line with a dilution colors its wells (`colorLinesOf`), so a second one no longer turns
  into a bracket. A well holding several splits side by side, each part fading with its own dose, and prints nothing;
  tubes and flasks split the same way. Brackets, outlines and their legend swatches fade by amount like the wells
  (`PlateIndicator.shade`) while their labels stay full strength, and the legend's shade key shows for them too.
  Evan's four protocols give the same names, answers and wells.
- **I1–I2 review** (a second reader, each fix with a test that failed before it and a Firefox check): a well holding a
  named line and an unnamed Fill or dilution split into a colored and an empty part instead of filling whole and
  printing nothing, so the unnamed line still shows; renaming a line, or leaving a box whose name becomes another
  line's (gamma → γ), no longer pulls the cursor back from where it was going; renaming a faded line to another
  line's name lands on that line's name instead of losing the cursor; after Clear the new-line box is on top again; the
  "stronger color" key takes a bracket's color when only brackets vary by amount.
- **I3** Controls (protocol file v23; Evan's four protocols converted, v22 copies in `Old versions/Version 22`, every
  name, answer and well unchanged). A Control row at the top of the well editor names the selected wells a control and
  colors them; typing renames the control while only these wells use it, a name another control has joins it, and Clear
  (or emptying the name) stops them being one. Controls are stored once for the protocol (`protocol.controls`, name and
  color) and wells point to one (`plateMap.control`); one no well uses is dropped. A new control's color is never one a
  line or another control shows, or looks like (`plateControls.ts`). Control wells fill with its color, stripes and
  brackets on top, and are labeled with its name instead of what they hold, tubes too, and beside a plate too small to
  print in (Evan: the labels show where the controls are; contents stay in the tooltip); the tooltip names it and the
  legend lists it under Controls, renamed and recolored there too. Moves, copy and paste, Clear, duplicating a plate and
  resizing labware carry it, and replicates shown as one stay apart from a control. Names offered say "on this plate",
  "in this protocol" or "used before": lab memory remembers a control's name once its box is left (Evan picked keeping a
  saved copy and starting the list empty, so nothing is lost). The grey given to names like "Untreated" is gone.
- **I4** The legend (Evan picked it over four styles in a mock): a row for each kind of well, named by everything in it
  but what every well holds (`plateLegend.ts`), its swatch drawn like the well, each name in it still renamed, recolored
  or put into a formula on its own; a plain amount is in the name only where one name has several. A row lacking
  something the closest fuller row has says so on a faded italic "−" line, and says nothing when the closest fuller rows
  differ in what they add. Controls are listed under Controls by their bold names, with a "+" line of what their wells
  hold and a "−" line of what they lack beside the fullest wells. A dose range is said once, in a key under the rows,
  beside shade steps in each name's color: drugs stepping down in the same wells share a line ("Drug A1 + Drug A2: 10 µM
  → 4.57 nM each, 1:3 dilution"), and a name at several plain amounts gets one too. The guessed Treatments and
  Conditions headings are gone, and the row groups wrap under the plate instead of running off it. A lone row of what
  every well holds is left out, since the plate says it already.
- **I4b** The legend reworked on Evan's real plate (2026-12-15), where three densities crossed with the drugs made 19
  rows: picked over a mock, every choice his. A block per name instead of a row per kind of well (`plateLegend.ts`),
  names always in the same wells sharing one ("Drug A1 + Drug A2"), on one grid across the width. Rows come from the
  wells: names that never share a well outside the controls sit on a row together (his drugs, two cell lines), the
  rest on a row before them, with no headings (he turned down grouping by Materials type). Under each name its range,
  high to low ("10 nM → 13.7 pM each, 1:3 dilution"), or its one amount; a name at several amounts lists each high to
  low with its wells and a small square of the shade those wells show (Evan: only there, not beside ranges). A block shows no count when Wells used or its amount lines already say it, and nothing a control
  says is said again on a row. A control is one block however many densities its wells hold: "−" lists every name in
  the other wells it lacks, "+" only what no other well holds ("DMSO 0.1%"). Wells holding exactly what a control's
  wells hold, amounts included, but not marked as it get an amber line under Controls whose "Select it" selects them,
  going to their plate first. One footer: a grey "brighter → darker = higher → lower" key, only when something fades,
  then Wells used. Numbers stay 8.00E+4. His R3 plate (with its controls marked in a copy) and his other three render
  without overflow, and "Select it" picks the one CPI well left unmarked. Pointing at a name to rename it keeps it on one
  line with the pencil beside it: the names take the block's free width, so the pencil no longer squeezes them.

- **I4c** Review of all the plate map work since the last push (three readers, every finding checked in the code, all
  applied at Evan's say-so, 2026-12-15). Copy, Delete, paste brings a dropped control back (or joins one named the
  same); typing in the Control box only renames the wells' own control, so emptying it or passing another control's
  name keeps its color, and joining or clearing waits for leaving the box; Clear after Add line, and naming a new line
  after one these wells hold, behave as I1 promised; a faded line shows its color; "Select it" stays on the shown
  plate and closes the well editor, and the amber line names the plate when it is another; every name in a block can be
  recolored; a line with no name gets its own block, named by its dose; a dilution made the same way twice is said
  once; tube and flask splits line up across neck and body. Rows of names now come from the wells in any line order:
  names share a row when they never share a well outside the controls and are on one line or meet the same other names
  (names in every well, or only ever inside one name's wells, don't count). A name at several amounts lists its wells
  with none as "no amount" (new wording); typed lists of doses fade by size; a split well follows the plate's line order;
  a control well holding nothing else is a used well (Wells used, Clear, paste, labels). Cleanups: four indicator fields
  only the old legend read, duplicated helpers (fill/stripe/band kind, used wells, dilution ranges, color button,
  pick-then-close), a hand-copied shade step, a shadowed name, and a per-well rescan that made a full 384-well plate
  redo about 300,000 steps per keystroke, now cached per plate.

- **I4d** The well editor shows only what the selected wells hold (Evan, 2026-12-15, after using it): the "Not in
  this well" rows from I1 are gone; a line only some of the selected wells hold says so on its row ("in 24 of 72
  wells") and reads its name from those wells, so typing there (which fills all of them) is never a surprise; an
  existing line still goes on the wells through Add line, whose name box offers the plate's other lines. A line that
  newly appears (a name typed that another line has) takes its place in the plate's order, and an emptied box keeps
  its row. The Control box lost its hint (the box, its placeholder and the labeled wells already say it), and every
  swatch in the editor and legend is drawn the way its wells show it (stripe, outline or fill) by the helpers the well
  tooltips already used; the legend's own copy is gone. A dilution with no unit, or a bare number
  on anything but cells, is marked "no unit" in amber on its row (Drug B and C had lost theirs: an open unit list only
  highlights what is typed until Enter or a click, so Tab now picks it, in every dropdown of the app). A specific one's
  hover line leaves out the material and ID its name already says ("D2044.PBMC" no longer gets "PBMC"); lots stay. The plate reads quieter (Evan picked both over mocks of his R3 plate): a
  well prints its dose and not its name (the color says which), a name only when it has no dose, and a well holding two
  drugs at one dose prints that dose; on small wells a control's wells print nothing and each block of them is labeled
  once beside the plate. Side labels are level and whole in a margin as wide as the longest, and say only the amount
  when the line holds one name ("8.00E+4 cells"); a top label too long for its column spreads into the next, moving up
  a row rather than touching another. Labels are measured at 6 px a character (they run about 5.5), not 6.5, so fewer are
  cut short. A top label's overhang is
  measured in pixels from the drawn line, not rounded to whole columns (Evan's narrower window pushed "No Stim" and
  "CPI Only" into the wells as overlapping tags), and up to three rows of labels sit above the plate before any falls
  back to a tag.

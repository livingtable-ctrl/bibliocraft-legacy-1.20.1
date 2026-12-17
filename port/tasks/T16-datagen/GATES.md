# Gates: T16 Datagen port, re-run and data diff against 1.21.1

OWNS: forge/src/data/**, forge/src/main/generated/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/apiimpl/BibliocraftDatagenHelperImpl.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/DatagenUtil.java, port/tasks/T16-datagen/**, port/timelog/T16.md, port/notes/T16/**

Scope: Port the 10 datagen providers to Forge 47 (`FinishedRecipe` recipe output, the tag targets from tag-map.json: a `forge:` or vanilla tag, or a port-shipped `c:` tag with 1.21.1's contents (Q10), a `conditions` key with `forge:mod_loaded` (Forge 47 reads only `conditions` in recipes and advancements; ruling R5-2), Forge intersection ingredient or its 1.20.1 equivalent, `seamkit:copy_components` in the clipboard and sword-pedestal loot tables, no `minecraft:dyeable` tag, `ItemTags.MUSIC_DISCS` for the disc rack), run `runData`, commit the output and prove it is the 1.21.1 data in 1.20.1 shape. Stage B, wave 5. Needs: T8-T15 (the main source compiles). Model Sonnet / medium (R1), tier judgment, 2.25 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T16-datagen/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T16-datagen/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the files this task owns compile against Forge 47.4 + Seam Kit 0.1 with Java 17: javac reports 0 errors in them in every source set (main, api, data and test, compiled in one run in which each of the four compile tasks really ran; errors elsewhere are other tasks' and are not counted)
  CHECK: node tools/run-gradle.mjs --task T16 --quiet --peak-mb 3277 --allow-fail :forge:compileJava :forge:compileApiJava :forge:compileDataJava :forge:compileTestJava && node tools/owned-errors.mjs --task T16 --all-source-sets --owns-from port/tasks/T16-datagen/GATES.md
  EXPECT: OWNED ERRORS 0
  EVIDENCE: pending

- [ ] G2: no 1.21-only API is left in the owned files (the residue list is every pattern row of port/API-DELTA.md that has a 1.20.1 replacement)
  CHECK: node tools/port-helper/lint/residue.mjs --owns-from port/tasks/T16-datagen/GATES.md
  EXPECT: RESIDUE OK
  EVIDENCE: pending

- [ ] G3: runData completes and rewrites forge/src/main/generated
  CHECK: node tools/run-gradle.mjs --task T16 :forge:runData
  EXPECT: BUILD SUCCESSFUL
  EVIDENCE: pending

- [ ] G4: the generated data is the 1.21.1 data in 1.20.1 shape: blockstates and models identical to 52b2346, loot tables, recipes, advancements and tags equal after only the declared rewrites (plural folders, tag-map.json, result `item`, advancement item predicates (an item id becomes a one-element `items` list, a `#tag` becomes `tag`, never an `items` list of tags), `neoforge:conditions` becomes `conditions` with `forge:` condition type ids, other `neoforge:` keys become `forge:`, `seamkit:copy_components`, result `components` becomes Forge `nbt` in Seam Kit's encoding (`minecraft:dyed_color` becomes `display.color`; a component with no determined encoding stops the tool), and the declared substitutions R5-14 (the `minecraft:ominous_bottle` entry of potion_shelf_potions is written `{"id":"minecraft:ominous_bottle","required":false}`) and R5-15 (key C `minecraft:crafter` becomes `minecraft:dropper` in the 11 fancy_crafter recipes)), with both sides passed through one normaliser that removes only what 1.20.1 treats as default or the same value (`sends_telemetry_event: false`, `show_notification: true` on shaped recipes, a result `count` of 1, the order of requirement lists and of the names inside them, SNBT written as a string versus an object, and a single-branch `forge:conditional` wrapper versus plain `conditions`); any `minecraft:` item or block id that does not exist on 1.20.1 is refused unless it is on the substitution list; a `components` key left in the output is refused, and the file count per category equals upstream's minus the declared drops
  CHECK: node tools/port-helper/compare/generated.mjs --compare forge/src/main/generated
  EXPECT: GENERATED MATCH
  EVIDENCE: pending

- [ ] G5: no 1.21 shape is left in the generated data (singular folders, `neoforge:` keys, `minecraft:copy_components`, and any `c:` tag that is not on tag-map.json's port-shipped list: mapped ones must have been rewritten and unmapped ones are refused; Q10)
  CHECK: node tools/port-helper/resources/resources.mjs --check forge/src/main/generated --tag-map tools/port-helper/compare/tag-map.json
  EXPECT: RESOURCES CLEAN
  EVIDENCE: pending

- [ ] G6: planted fault: generated.mjs fails on a temp copy of the output where one blockstate variant model and one recipe ingredient were changed
  CHECK: node tools/port-helper/compare/generated.mjs --plant forge/src/main/generated
  EXPECT: PLANTED CAUGHT 2/2
  EVIDENCE: pending

- [ ] G7: port/timelog/T16.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T16
  EXPECT: TIMELOG OK T16
  EVIDENCE: pending

- [ ] G8: an Opus advisor reviewed this task's final diff and gate output: port/notes/T16/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T16 --owns-from port/tasks/T16-datagen/GATES.md
  EXPECT: REVIEW OK T16
  EVIDENCE: pending

# Gates: T11 Furniture, lights, clocks, signs, crafter

OWNS: forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/table/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/seat/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/deskbell/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/fancylight/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/fancysign/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/clock/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/plumbline/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/tapemeasure/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/lockandkey/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/redstonebook/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/content/fancycrafter/**, port/tasks/T11-furniture-blocks/**, port/timelog/T11.md, port/notes/T11/**

Scope: Table, seat (entity: `defineSynchedData()`, 1.20.1 rider offsets), desk bell, fancy lantern/lamp (`FIRESTARTER_LIGHT` replaced exactly as NeoForge 21.1 behaves, coordinator ruling with evidence in PLAN.md section 3: flint and steel and a hand-used fire charge light it in `use`; a dispensed flint and steel lights it through a wrapper around the registered flint-and-steel dispenser behaviour, read through the port's access-transformer line, which delegates to that exact original object for every other block; a dispensed fire charge must NOT light it and its dispenser behaviour is left untouched), fancy sign (`ToolActions.AXE_WAX_OFF`, sync packet), clocks (`getDayTimePerTick` has no 1.20.1 equivalent: vanilla day length, as Seam Kit's copy does), plumb line, tape measure, lock and key, redstone book, fancy crafter (`CraftingInput` -> `CraftingContainer`, `RecipeHolder` unwrapped). Stage B, wave 4. Needs: T8, T9. Model Sonnet / medium (R1), tier judgment, 1.5 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T11-furniture-blocks/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T11-furniture-blocks/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the files this task owns compile against Forge 47.4 + Seam Kit 0.1 with Java 17: javac reports 0 errors in them in every source set (main, api, data and test, compiled in one run in which each of the four compile tasks really ran; errors elsewhere are other tasks' and are not counted)
  CHECK: node tools/run-gradle.mjs --task T11 --quiet --peak-mb 3277 --allow-fail :forge:compileJava :forge:compileApiJava :forge:compileDataJava :forge:compileTestJava && node tools/owned-errors.mjs --task T11 --all-source-sets --owns-from port/tasks/T11-furniture-blocks/GATES.md
  EXPECT: OWNED ERRORS 0
  EVIDENCE: pending

- [ ] G2: no 1.21-only API is left in the owned files (the residue list is every pattern row of port/API-DELTA.md that has a 1.20.1 replacement)
  CHECK: node tools/port-helper/lint/residue.mjs --owns-from port/tasks/T11-furniture-blocks/GATES.md
  EXPECT: RESIDUE OK
  EVIDENCE: pending

- [ ] G3: no owned method keeps a 1.21 override signature that 1.20.1 would silently never call (load/save with a provider, useItemOn, useWithoutItem, appendHoverText with a context, implicit components, getCloneItemStack with LevelReader, ...)
  CHECK: node tools/port-helper/lint/silent-override.mjs --owns-from port/tasks/T11-furniture-blocks/GATES.md
  EXPECT: SILENT-OVERRIDE OK
  EVIDENCE: pending

- [ ] G4: every owned block entity, entity and saved-data class reads and writes exactly the NBT keys its 1.21.1 original (52b2346) does, so worlds and block-entity data keep 1.21.1's save format
  CHECK: node tools/port-helper/compare/nbt-keys.mjs --owns-from port/tasks/T11-furniture-blocks/GATES.md
  EXPECT: NBT KEYS OK
  EVIDENCE: pending

- [ ] G5: every owned Codec, MapCodec and StreamCodec definition is the 1.21.1 original line for line, apart from lines marked `API-DIFF <ref>`, where the ref is a port/API-DELTA.md row id (`AD-...`) or a seamkit/NOTES/api-differences.md section heading plus API name (that file has no row ids) (same save and wire format)
  CHECK: node tools/port-helper/compare/codecs.mjs --owns-from port/tasks/T11-furniture-blocks/GATES.md
  EXPECT: CODECS OK
  EVIDENCE: pending

- [ ] G6: each owned 1.21.1 useItemOn / useWithoutItem pair is merged into one 1.20.1 Block#use, and port/notes/T11/interactions.md has one row per upstream branch (item check, sneak, off-hand, pass-to-default) naming the 1.20.1 branch that keeps it
  CHECK: node tools/port-helper/compare/interactions.mjs --owns-from port/tasks/T11-furniture-blocks/GATES.md --table port/notes/T11/interactions.md
  EXPECT: INTERACTIONS OK
  EVIDENCE: pending

- [ ] G7: planted fault: interactions.mjs catches a temp copy of the table where one upstream branch row is missing
  CHECK: node tools/port-helper/compare/interactions.mjs --plant port/notes/T11/interactions.md
  EXPECT: PLANTED CAUGHT
  EVIDENCE: pending

- [ ] G8: port/timelog/T11.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T11
  EXPECT: TIMELOG OK T11
  EVIDENCE: pending

- [ ] G9: an Opus advisor reviewed this task's final diff and gate output: port/notes/T11/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T11 --owns-from port/tasks/T11-furniture-blocks/GATES.md
  EXPECT: REVIEW OK T11
  EVIDENCE: pending

# Gates: T8 Registration, API and loader glue

OWNS: forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/Bibliocraft.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/BCEventHandler.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/BCConfig.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/init/**, forge/src/api/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/apiimpl/BibliocraftWoodTypeRegistryImpl.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/apiimpl/LockAndKeyBehaviorsImpl.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/apiimpl/package-info.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/holder/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/CompatUtil.java, port/tasks/T8-registration-glue/**, port/timelog/T8.md, port/notes/T8/**

Scope: Mod entry and event wiring on Forge (`FMLJavaModLoadingContext` bus, `MinecraftForge.EVENT_BUS`), `DeferredHolder`/`DeferredBlock`/`DeferredItem` to `RegistryObject` (custom holders in util/holder rebased), `Properties.ofFullCopy` to `copy`, `IMenuTypeExtension` to `IForgeMenuType`, `ModConfigSpec` to `ForgeConfigSpec`, `Components.register`/`registerDefault` for the six components, `Payloads.registrar("bibliocraft", ...)` and `SeamLoot.enableCopyComponents()` in the constructor, the API's events as Forge events, and the capability-registration side of BCEventHandler. Stage B, wave 3. Needs: T7. Model Sonnet / medium (R1), tier judgment, 3 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T8-registration-glue/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T8-registration-glue/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the files this task owns compile against Forge 47.4 + Seam Kit 0.1 with Java 17: javac reports 0 errors in them in every source set (main, api, data and test, compiled in one run in which each of the four compile tasks really ran; errors elsewhere are other tasks' and are not counted)
  CHECK: node tools/run-gradle.mjs --task T8 --quiet --allow-fail :forge:compileJava :forge:compileApiJava :forge:compileDataJava :forge:compileTestJava && node tools/owned-errors.mjs --task T8 --all-source-sets --owns-from port/tasks/T8-registration-glue/GATES.md
  EXPECT: OWNED ERRORS 0
  EVIDENCE: pending

- [ ] G2: no 1.21-only API is left in the owned files (the residue list is every pattern row of port/API-DELTA.md that has a 1.20.1 replacement)
  CHECK: node tools/port-helper/lint/residue.mjs --owns-from port/tasks/T8-registration-glue/GATES.md
  EXPECT: RESIDUE OK
  EVIDENCE: pending

- [ ] G3: no owned method keeps a 1.21 override signature that 1.20.1 would silently never call (load/save with a provider, useItemOn, useWithoutItem, appendHoverText with a context, implicit components, getCloneItemStack with LevelReader, ...)
  CHECK: node tools/port-helper/lint/silent-override.mjs --owns-from port/tasks/T8-registration-glue/GATES.md
  EXPECT: SILENT-OVERRIDE OK
  EVIDENCE: pending

- [ ] G4: every owned Codec, MapCodec and StreamCodec definition is the 1.21.1 original line for line, apart from lines marked `API-DIFF <ref>`, where the ref is a port/API-DELTA.md row id (`AD-...`) or a seamkit/NOTES/api-differences.md section heading plus API name (that file has no row ids) (same save and wire format)
  CHECK: node tools/port-helper/compare/codecs.mjs --owns-from port/tasks/T8-registration-glue/GATES.md
  EXPECT: CODECS OK
  EVIDENCE: pending

- [ ] G5: registry ids, config keys and the payload set (ids and directions) equal the 1.21.1 original's
  CHECK: node tools/port-helper/compare/ids.mjs --registry --config --payloads --owns-from port/tasks/T8-registration-glue/GATES.md
  EXPECT: IDS OK registry, config, payloads
  EVIDENCE: pending

- [ ] G6: planted fault: ids.mjs fails on a temp copy of BCBlocks with one registry name changed
  CHECK: node tools/port-helper/compare/ids.mjs --plant forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/init/BCBlocks.java
  EXPECT: PLANTED CAUGHT
  EVIDENCE: pending

- [ ] G7: port/timelog/T8.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T8
  EXPECT: TIMELOG OK T8
  EVIDENCE: pending

- [ ] G8: an Opus advisor reviewed this task's final diff and gate output: port/notes/T8/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T8 --owns-from port/tasks/T8-registration-glue/GATES.md
  EXPECT: REVIEW OK T8
  EVIDENCE: pending

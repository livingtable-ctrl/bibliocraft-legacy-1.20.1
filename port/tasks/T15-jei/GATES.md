# Gates: T15 JEI integration on the JEI 15.75 API

OWNS: forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/jei/**, port/tasks/T15-jei/**, port/timelog/T15.md, port/notes/T15/**

Scope: The 4 JEI files against `jei-1.20.1-forge-api` 15.75.0.244 (compile-only) and the runtime jar in dev: recipe category on `PrintingTableRecipe` instead of `RecipeHolder`, `IRecipeCategory#draw` for any JEI 19 widget the 15.x API lacks, `IIngredientSubtypeInterpreter` for dyed colour, the transfer handler, and the wood/colour visibility config. Stage B, wave 4. Needs: T13. Model Sonnet / medium (R1), tier judgment, 1 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T15-jei/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T15-jei/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the files this task owns compile against Forge 47.4 + Seam Kit 0.1 with Java 17: javac reports 0 errors in them in every source set (main, api, data and test, compiled in one run in which each of the four compile tasks really ran; errors elsewhere are other tasks' and are not counted)
  CHECK: node tools/run-gradle.mjs --task T15 --quiet --peak-mb 3277 --allow-fail :forge:compileJava :forge:compileApiJava :forge:compileDataJava :forge:compileTestJava && node tools/owned-errors.mjs --task T15 --all-source-sets --owns-from port/tasks/T15-jei/GATES.md
  EXPECT: OWNED ERRORS 0
  EVIDENCE: pending

- [ ] G2: no 1.21-only API is left in the owned files (the residue list is every pattern row of port/API-DELTA.md that has a 1.20.1 replacement)
  CHECK: node tools/port-helper/lint/residue.mjs --owns-from port/tasks/T15-jei/GATES.md
  EXPECT: RESIDUE OK
  EVIDENCE: pending

- [ ] G3: planted fault: residue.mjs catches a 1.21-only `net.neoforged` import planted in a temp copy of PrintingTableRecipeCategory (the JEI 15.75 API for 1.20.1 holds every `mezz.jei.api` class upstream imports, `IRecipeWidget` included, so a JEI name cannot be the plant)
  CHECK: node tools/port-helper/lint/residue.mjs --plant forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/jei/PrintingTableRecipeCategory.java
  EXPECT: PLANTED CAUGHT
  EVIDENCE: pending

- [ ] G4: port/timelog/T15.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T15
  EXPECT: TIMELOG OK T15
  EVIDENCE: pending

- [ ] G5: an Opus advisor reviewed this task's final diff and gate output: port/notes/T15/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T15 --owns-from port/tasks/T15-jei/GATES.md
  EXPECT: REVIEW OK T15
  EVIDENCE: pending

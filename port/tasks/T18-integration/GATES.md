# Gates: T18 Integration: full build, CI, server boot, NeoForge load check

OWNS: .github/**, port/reports/integration/**, port/tasks/T18-integration/**, port/timelog/T18.md, port/notes/T18/**

Scope: The branch-level checks on the joined work: clean `build`, the whole GameTest suite again (also in CI), whole-tree lint, residue and the behaviour-diff tools, a dedicated server boot to "Done" with no client class loaded, a NeoForge 47.1.x load check of the Forge jar, CI green on the pushed commit (push only after the owner's own yes, R4). Stage B, wave 7. Needs: T1-T17, T22. Model Sonnet / medium (R1), tier judgment, 0.75 pd, claims: gradle, test-server. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T18-integration/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T18-integration/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: a clean build of the whole repository succeeds
  CHECK: node tools/run-gradle.mjs --task T18 clean build
  EXPECT: BUILD SUCCESSFUL
  EVIDENCE: pending

- [ ] G2: the whole GameTest suite passes on the joined tree and covers the frozen list
  CHECK: node tools/run-gradle.mjs --task T18 :forge:runGameTestServer && node tools/gametest/check-gametests.mjs --task T18 --coverage port/tests/COVERAGE.md
  EXPECT: /GAMETESTS OK \d+ passed 0 failed[\s\S]*COVERAGE OK/
  EVIDENCE: pending

- [ ] G3: whole tree: no silent override, no 1.21 residue, no username or local path
  CHECK: node tools/port-helper/lint/silent-override.mjs --all && node tools/port-helper/lint/residue.mjs --all && node tools/infra/scan-paths.mjs
  EXPECT: /SILENT-OVERRIDE OK[\s\S]*RESIDUE OK[\s\S]*PATH SCAN OK/
  EVIDENCE: pending

- [ ] G4: whole tree against 1.21.1: NBT keys, codecs and payloads, registry ids and config keys, and the generated data all still match after every task and cherry-pick joined
  CHECK: node tools/port-helper/compare/nbt-keys.mjs --all && node tools/port-helper/compare/codecs.mjs --all && node tools/port-helper/compare/ids.mjs --all && node tools/port-helper/compare/generated.mjs --compare forge/src/main/generated
  EXPECT: /NBT KEYS OK[\s\S]*CODECS OK[\s\S]*IDS OK[\s\S]*GENERATED MATCH/
  EVIDENCE: pending

- [ ] G5: the CI workflow as T18 leaves it still builds on Java 17, runs runGameTestServer and the Node checks
  CHECK: node tools/infra/check-ci.mjs
  EXPECT: CI CONFIG OK
  EVIDENCE: pending

- [ ] G6: a dedicated server (Forge 47.4.x) boots to "Done" and stops, and its log loads no client-only class (BCClientEventHandler, ClientUtil, DynamicBlockModel and the rest of client/**)
  CHECK: node tools/infra/server-boot.mjs --task T18
  EXPECT: SERVER BOOT OK no client classes
  EVIDENCE: pending

- [ ] G7: planted fault: server-boot's log check fails on a canned log with one client class loaded
  CHECK: node tools/infra/server-boot.mjs --control
  EXPECT: CONTROL OK server-boot
  EVIDENCE: pending

- [ ] G8: a NeoForge 47.1.x dedicated server with the Forge jar boots to "Done" (load check only); the checker itself writes the real boot log, with any username or local path masked and none left, to the fixed path port/reports/integration/neoforge-47.1-boot.log, and the second command judges that saved copy; if the judge misses on the real log, T18 sends the coordinator an R18 request and never edits the checker
  CHECK: node tools/infra/server-boot.mjs --task T18 --neoforge 47.1 && node tools/infra/server-boot.mjs --log port/reports/integration/neoforge-47.1-boot.log --neoforge 47.1
  EXPECT: /SERVER BOOT OK neoforge 47\.1[\s\S]*SERVER BOOT OK neoforge 47\.1/
  EVIDENCE: pending

- [ ] G9: GitHub Actions is green on the pushed HEAD, GameTest job included (read through the GitHub API; pushing needs the owner's own yes, R4)
  CHECK: node tools/infra/ci-status.mjs HEAD --require-gametests
  EXPECT: /CI OK \d+\/\d+ checks, gametests passed/
  EVIDENCE: pending

- [ ] G10: the modpack hook stays isolated on the full compiled tree: with a sample forge/modpack.gradle present, the built dev jar and the reobfuscated release jar (sha256), the runtimeClasspath and the classpaths of the four non-modpack runs are identical with and without `-Pbibliocraft.modpack`, and the default build prints `modpack hook: off`; the control runs Gradle as T18 with nothing excluded, asserts the jars hold .class files, and the planted faults still fail
  CHECK: node tools/infra/check-modpack-isolation.mjs --task T18 && node tools/infra/check-modpack-isolation.mjs --task T18 --control
  EXPECT: /modpack hook: off[\s\S]*MODPACK HOOK ISOLATED jar, runtimeClasspath, 4 run classpaths[\s\S]*CONTROL OK check-modpack-isolation 4\/4/
  EVIDENCE: pending

- [ ] G11: port/timelog/T18.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T18
  EXPECT: TIMELOG OK T18
  EVIDENCE: pending

- [ ] G12: an Opus advisor reviewed this task's final diff and gate output: port/notes/T18/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T18 --owns-from port/tasks/T18-integration/GATES.md
  EXPECT: REVIEW OK T18
  EVIDENCE: pending

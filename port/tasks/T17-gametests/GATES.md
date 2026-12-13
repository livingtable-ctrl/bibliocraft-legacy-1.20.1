# Gates: T17 GameTests: behaviour against the 1.21.1 original

OWNS: forge/src/test/**, port/tasks/T17-gametests/**, port/timelog/T17.md, port/notes/T17/**

Scope: Replace the NeoForge test framework with vanilla `@GameTestHolder` tests that cover every name in the frozen port/tests/COVERAGE.md (T17 does not edit that list or the checker; both are someone else's): content identity against the T6 fixtures (registry ids, block states, recipe ids, loot, tag contents against 1.21.1's `c:` tags), NBT round trips for the 19 block-entity and entity types, the six components and the vanilla views, the 18 merged interaction blocks (expected outcomes from the T9-T12 tables), the plan's checklist, the three `CraftingInput` ports and the dispenser lighting (which must wrap vanilla's dispenser behaviours, not replace them). The tests read fixtures from tools/gametest/fixtures; a `-Dbibliocraft.test.plantFault=fixtures` switch flips one expected block-state value and one recipe id at load. Stage B, wave 5. Needs: T6 (fixtures and checker), T16 to run (writing can start with T16). Model Sonnet / medium (R1), tier judgment, 2.5 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T17-gametests/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T17-gametests/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the GameTest server runs every test and all pass; the number run equals the number of @GameTest methods in forge/src/test (counted from source)
  CHECK: node tools/run-gradle.mjs --task T17 :forge:runGameTestServer && node tools/gametest/check-gametests.mjs --task T17
  EXPECT: /GAMETESTS OK \d+ passed 0 failed/
  EVIDENCE: pending

- [ ] G2: every name in the frozen port/tests/COVERAGE.md has a passing test
  CHECK: node tools/gametest/check-gametests.mjs --task T17 --coverage port/tests/COVERAGE.md
  EXPECT: /COVERAGE OK (\d+)\/\1/
  EVIDENCE: pending

- [ ] G3: planted fault: with `-Dbibliocraft.test.plantFault=fixtures` the suite fails, and it names both planted tests
  CHECK: node tools/run-gradle.mjs --task T17 --allow-fail :forge:runGameTestServer -Dbibliocraft.test.plantFault=fixtures && node tools/gametest/check-gametests.mjs --task T17 --expect-planted
  EXPECT: PLANTED FAULT CAUGHT 2/2
  EVIDENCE: pending

- [ ] G4: port/timelog/T17.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T17
  EXPECT: TIMELOG OK T17
  EVIDENCE: pending

- [ ] G5: an Opus advisor reviewed this task's final diff and gate output: port/notes/T17/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T17 --owns-from port/tasks/T17-gametests/GATES.md
  EXPECT: REVIEW OK T17
  EVIDENCE: pending

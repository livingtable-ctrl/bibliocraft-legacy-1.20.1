# Gates: T22 Upstream fixes after 52b2346: classify, cherry-pick with tests

OWNS: forge/src/main/java/**, forge/src/test/java/com/github/minecraftschurlimods/bibliocraft/test/upstreamfix/**, port/tasks/T22-upstream-fixes/**, port/timelog/T22.md, port/notes/T22/**

Scope: Upstream's `main` (26.1 line) and `dev/v2` carry about 108 commits after 52b2346. Some fixes are already in 52b2346 (the armor-stand dupe fix 1e0ebad, the cloning-leftovers fix bd9e532); others are not obviously there (2f0244f clock data loss and cookie jar always full, 0febac8 table crash, 07f5af7 disc rack crashes, 5f8d968 inventory contents not dropping). Classify every commit in port/notes/T22/upstream-fixes.md as present, taken (cherry-picked by hand to 1.20.1 with a GameTest named in the table), not applicable (26.1-only API, content or textures), or declined (a known difference, which goes to the coordinator because a player may notice it). Taking new content (for example the pride bookcase textures) is not a fix and is declined unless the owner asks. Stage B, wave 6. Needs: T17; approved by the owner 2026-12-12 ("Yes, all three"): a git fetch of upstream's main and dev/v2 branches, done by this task when it runs. Model Sonnet / medium (R1), tier judgment, 1 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T22-upstream-fixes/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T22-upstream-fixes/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: no 1.21-only API is left in the owned files (the residue list is every pattern row of port/API-DELTA.md that has a 1.20.1 replacement)
  CHECK: node tools/port-helper/lint/residue.mjs --owns-from port/tasks/T22-upstream-fixes/GATES.md
  EXPECT: RESIDUE OK
  EVIDENCE: pending

- [ ] G2: no owned method keeps a 1.21 override signature that 1.20.1 would silently never call (load/save with a provider, useItemOn, useWithoutItem, appendHoverText with a context, implicit components, getCloneItemStack with LevelReader, ...)
  CHECK: node tools/port-helper/lint/silent-override.mjs --owns-from port/tasks/T22-upstream-fixes/GATES.md
  EXPECT: SILENT-OVERRIDE OK
  EVIDENCE: pending

- [ ] G3: every owned block entity, entity and saved-data class reads and writes exactly the NBT keys its 1.21.1 original (52b2346) does, so worlds and block-entity data keep 1.21.1's save format
  CHECK: node tools/port-helper/compare/nbt-keys.mjs --owns-from port/tasks/T22-upstream-fixes/GATES.md
  EXPECT: NBT KEYS OK
  EVIDENCE: pending

- [ ] G4: every owned Codec, MapCodec and StreamCodec definition is the 1.21.1 original line for line, apart from lines marked `API-DIFF <ref>`, where the ref is a port/API-DELTA.md row id (`AD-...`) or a seamkit/NOTES/api-differences.md section heading plus API name (that file has no row ids) (same save and wire format)
  CHECK: node tools/port-helper/compare/codecs.mjs --owns-from port/tasks/T22-upstream-fixes/GATES.md
  EXPECT: CODECS OK
  EVIDENCE: pending

- [ ] G5: every upstream commit reachable from upstream main and dev/v2 but not from 52b2346 (at least the 108 that main alone held at 2026-12-12T03:47Z; measurement recorded in PLAN.md section 8, risk 9) is classified in port/notes/T22/upstream-fixes.md; each of the six named SHAs 1e0ebad, bd9e532, 2f0244f, 0febac8, 07f5af7 and 5f8d968 is either present or applied with a GameTest that exists and passed in the last run, or listed as a known difference with a reason and a coordinator ruling
  CHECK: node tools/port-helper/compare/upstream-fixes.mjs --check port/notes/T22/upstream-fixes.md --min-commits 108 --require 1e0ebad,bd9e532,2f0244f,0febac8,07f5af7,5f8d968
  EXPECT: /UPSTREAM FIXES OK \d+ commits, 6\/6 named settled/
  EVIDENCE: pending

- [ ] G6: port/notes/T22/upstream-fixes.md records the exact command `git rev-list --count 52b2346a13ca9406a0ff3c24c07dfd6e4414d159..upstream/main` and its output; re-running it gives the same number, and that number is at least 108
  CHECK: node tools/port-helper/compare/upstream-fixes.mjs --check-revlist port/notes/T22/upstream-fixes.md --min-commits 108
  EXPECT: /REVLIST OK \d+ >= 108/
  EVIDENCE: pending

- [ ] G7: planted faults: (1) with a stub git on PATH whose `rev-list --count` prints 107 and a temp copy of the table that records that same command and 107, the re-run equality holds, so only the >= 108 floor can fail it, and it must; (2) a temp copy whose recorded command names another range than 52b2346a13ca9406a0ff3c24c07dfd6e4414d159..upstream/main must fail
  CHECK: node tools/port-helper/compare/upstream-fixes.mjs --check-revlist port/notes/T22/upstream-fixes.md --min-commits 108 --plant
  EXPECT: PLANTED CAUGHT 2/2
  EVIDENCE: pending

- [ ] G8: T22 only added test files: every test file that existed at the commit named in port/notes/T17/review.md is byte-identical, and new tests sit only in the upstreamfix package
  CHECK: node tools/port-helper/compare/upstream-fixes.mjs --tests-unchanged port/notes/T17/review.md
  EXPECT: /TESTS UNCHANGED \d+ files/
  EVIDENCE: pending

- [ ] G9: planted fault: upstream-fixes fails on a temp copy of the table with one commit row removed and one "taken" row naming a missing test
  CHECK: node tools/port-helper/compare/upstream-fixes.mjs --plant port/notes/T22/upstream-fixes.md
  EXPECT: PLANTED CAUGHT 2/2
  EVIDENCE: pending

- [ ] G10: after the cherry-picks the whole GameTest suite passes
  CHECK: node tools/run-gradle.mjs --task T22 :forge:runGameTestServer && node tools/gametest/check-gametests.mjs --task T22 --coverage port/tests/COVERAGE.md
  EXPECT: /GAMETESTS OK \d+ passed 0 failed[\s\S]*COVERAGE OK/
  EVIDENCE: pending

- [ ] G11: port/timelog/T22.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T22
  EXPECT: TIMELOG OK T22
  EVIDENCE: pending

- [ ] G12: an Opus advisor reviewed this task's final diff and gate output: port/notes/T22/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T22 --owns-from port/tasks/T22-upstream-fixes/GATES.md
  EXPECT: REVIEW OK T22
  EVIDENCE: pending

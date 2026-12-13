# Gates: T19 Stage C: in-game check, modpack smoke, XP fluid, and the owner's approval

OWNS: port/reports/ingame/**, forge/modpack.gradle, port/tasks/T19-ingame-check/**, port/timelog/T19.md, port/notes/T19/**

Scope: An automated client smoke run (dev client joins a fresh world, places one of every block, opens every screen, renders frames, saves, reloads, quits); a `runModpackGameTestServer` run configuration in `forge/modpack.gradle` (the one build file T19 may write; the pack mods go on its own runtime classpath, which `-D` properties cannot do), a modpack smoke boot with the pack in port/tests/COVERAGE.md section 6 (Create, Quark, Supplementaries, Create: Enchantment Industry, JEI) plus the `xp_fluid_from_other_mod` GameTest in that pack; and a written checklist for the owner covering the plan's manual checks (big book on a lectern, typewriter to printing table, tape measure, clock chimes, fancy sign formatting with two players, stockroom catalog, disc rack holds and returns discs, JEI categories and dyed subtypes, config). The owner plays and approves. Stage C, wave 8. Needs: T18; JEI runtime is covered by Q9; download approved by the owner 2026-12-12 ("Yes, all three"): the pack mods Create, Quark, Supplementaries and Create: Enchantment Industry, fetched by this task when it runs. Model Sonnet / medium (R1), tier judgment, 1.25 pd, claims: gradle, dev-client (the modpack boot is a Gradle GameTest-server run under the Gradle claim, not a manual runServer, so no test-server claim). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T19-ingame-check/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T19-ingame-check/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the client smoke run joins a world, places every block, opens every screen, reloads the world and exits with no error or missing-texture/model line in the log
  CHECK: node tools/run-gradle.mjs --task T19 --claim dev-client :forge:runClient -Dbibliocraft.smoke=true && node tools/infra/check-client-smoke.mjs --task T19
  EXPECT: /CLIENT SMOKE OK \d+ blocks, \d+ screens/
  EVIDENCE: pending

- [ ] G2: planted fault: the smoke-log check fails on a canned log with one missing model, one exception, a count mismatch, a missing DONE line, a missing world reload, a registered block id never placed, a menu type never opened and a non-menu screen never opened, and each expected-list reader (blocks, menus, non-menu screens) counting a canned tree exactly, an abstract screen class and a container screen not counted
  CHECK: node tools/infra/check-client-smoke.mjs --control
  EXPECT: CONTROL OK check-client-smoke 9/9
  EVIDENCE: pending

- [ ] G3: the modpack server boots to "Done" with no ERROR from bibliocraft or seamkit and no tag warning naming bibliocraft, and in that pack the XP-fluid mod's fluid enters the iron printing table's tank
  CHECK: node tools/run-gradle.mjs --task T19 :forge:runModpackGameTestServer -Pbibliocraft.modpack && node tools/gametest/check-modpack-log.mjs --task T19 && node tools/gametest/check-gametests.mjs --task T19 --modpack-section port/tests/COVERAGE.md
  EXPECT: /MODPACK LOG OK[\s\S]*GAMETESTS OK 1 passed 0 failed/
  EVIDENCE: pending

- [ ] G4: the owner played through port/reports/ingame/checklist.md and approved it; port/reports/ingame/approval.md quotes the owner's own words with the time, as the coordinator relayed them
  EVIDENCE: pending

- [ ] G5: port/timelog/T19.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T19
  EXPECT: TIMELOG OK T19
  EVIDENCE: pending

- [ ] G6: an Opus advisor reviewed this task's final diff and gate output: port/notes/T19/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T19 --owns-from port/tasks/T19-ingame-check/GATES.md
  EXPECT: REVIEW OK T19
  EVIDENCE: pending

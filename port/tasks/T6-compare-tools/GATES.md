# Gates: T6 Behaviour-diff tools, test fixtures and test checkers against the 1.21.1 original

OWNS: tools/port-helper/compare/**, tools/gametest/**, port/tasks/T6-compare-tools/**, port/timelog/T6.md, port/notes/T6/**

Scope: Tools that read the 1.21.1 original from git (52b2346) and the port tree, written before any porting so no porting task writes its own judge: `nbt-keys.mjs` (NBT keys per class), `codecs.mjs` (codec definitions, payload ids and directions; an `API-DIFF <row id>` mark must name the API-DELTA or api-differences row it covers), `interactions.mjs` (useItemOn/useWithoutItem branch tables), `ids.mjs` (registry ids, config keys, payload ids), `sprites.mjs` (GUI sprites moved to standalone textures, same bytes), `generated.mjs` (datagen output vs upstream generated data, with `tag-map.json` for `c:` -> `forge:` and the listed format rewrites), `upstream-fixes.mjs` (every upstream commit after 52b2346 classified, the six named SHAs required, existing test files unchanged, T22), and under `tools/gametest/`: `extract-fixtures.mjs` (block ids, block states, recipe ids, loot drops, NBT key sets, codec JSON, the 1.21.1 `c:` tag item sets from the NeoForge 21.1.238 and Minecraft 1.21.1 data, and the 1.20.1 item sets of each mapped tag from the Forge 47.4.x universal jar's `data/forge/tags` and the Minecraft 1.20.1 jar's `data/minecraft/tags` in the Gradle cache, resolved through nested tags), `check-gametests.mjs` (counts, coverage against the frozen port/tests/COVERAGE.md, planted-fault runs) and `check-modpack-log.mjs`. Port-shipped tags (where Forge 47 has no equivalent) use the `c:` namespace with 1.21.1's contents (Q10). Routing: any tag-map entry whose 1.20.1 item set is not exactly the 1.21.1 item set changes which items a recipe accepts, so it goes to `advisor` and then to the coordinator before it is written (R1, R7). Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate; Q10 answered (port-shipped tags use the `c:` namespace with 1.21.1's contents); download approved by the owner 2026-12-12 ("Yes, all three"): the NeoForge 21.1.238 and Minecraft 1.21.1 server jars, tag data only, fetched by this task when it runs. Model Sonnet / medium (R1), tier judgment, 1.25 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T6-compare-tools/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [x] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T6-compare-tools/GATES.md
  EXPECT: LINT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=4e3cd0a55e0b086fbec740fff3ba8ef0f65b8bab6d19558e782ed5d8bdf2aa2f; exit=0; EXPECT=matched; output-sha256=48630b7361dd44ee870917b12c3d19b9d7bdea738aaca16bb04d4cab83b772d2; output-bytes=8; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G1: no false alarms: on the unported tree (the upstream files just moved) nbt-keys, codecs, ids and sprites all pass
  CHECK: node tools/port-helper/compare/selftest.mjs --unported
  EXPECT: UNPORTED TREE OK 4 tools
  EVIDENCE: automatic-evidence=v1; definition-sha256=20240deee58739af5ff2cbd7cd5d9688c15c9b4e15e09dbfd442c4d3ba1136e3; exit=0; EXPECT=matched; output-sha256=f41734871a77e8303b4dd8ccb1b66b2e848f1ce543633eece904247af7439274; output-bytes=231; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G2: planted faults: a renamed NBT key, a changed codec field name without API-DIFF, an API-DIFF mark naming no row, a missing interaction row, a renamed registry id, a changed sprite byte, a changed blockstate variant, an unmapped `c:` tag, an unclassified upstream commit, a missing named upstream SHA and an edited existing test file are each caught on temp copies
  CHECK: node tools/port-helper/compare/selftest.mjs --control
  EXPECT: CONTROL OK 11/11
  EVIDENCE: automatic-evidence=v1; definition-sha256=dbb2b4d1ec9024e7c6e695148829e1d2971a016572d5caee9e348bddad6f1986; exit=0; EXPECT=matched; output-sha256=f24ddba47aaebbcef8bdd1c09005c785040fb0860d4071ec4a62055e102524e4; output-bytes=373; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [ ] G3: tag-map.json maps every distinct `c:` tag in the upstream generated data and every `Tags.Items/Blocks/Fluids` constant in the upstream code (so `c:experience` too) to a 1.20.1 tag; the counts measured from git 52b2346 at check time must still be stage A's 36 tags and 21 constants; each entry is either mapped to a `forge:` or vanilla tag or put on the port-shipped `c:` list; every entry records whether its 1.20.1 item set (from the Forge 47.4.x and Minecraft 1.20.1 tag data) equals the 1.21.1 fixture, and each entry that does not names its advisor and coordinator ruling
  CHECK: node tools/port-helper/compare/generated.mjs --check-map --expect-generated-tags 36 --expect-code-constants 21
  EXPECT: /TAG MAP COMPLETE (\d+)\/\1, \d+ exact, \d+ ruled/
  EVIDENCE: pending

- [x] G4: the fixtures are the 1.21.1 original's: re-extracting them from git 52b2346 and the two 1.21.1 data jars (sha256 recorded in the fixture header) reproduces tools/gametest/fixtures byte for byte
  CHECK: node tools/gametest/extract-fixtures.mjs --check
  EXPECT: FIXTURES MATCH 52b2346
  EVIDENCE: automatic-evidence=v1; definition-sha256=df26ffd7a88ae6019b1acd6cc80bdad80fab748a0450cb46de7d5d268b6cd249; exit=0; EXPECT=matched; output-sha256=a36af6b63279c11f7043f7824674b51bee993c46e853084736ff6634a31b3d77; output-bytes=23; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G5: planted faults: check-gametests fails on canned GameTest logs with one failed test, with fewer tests run than declared, with a COVERAGE.md name missing, and with the planted-fault run passing; check-modpack-log fails on a canned log with a `bibliocraft` ERROR line and one with a tag warning naming `bibliocraft`
  CHECK: node tools/gametest/check-gametests.mjs --control && node tools/gametest/check-modpack-log.mjs --control
  EXPECT: /CONTROL OK check-gametests 4\/4[\s\S]*CONTROL OK check-modpack-log 2\/2/
  EVIDENCE: automatic-evidence=v1; definition-sha256=cdc0ad446d5c3e78b8d7df0b928a64e5f6bfd00d02c30f77d11ad6667dfc0522; exit=0; EXPECT=matched; output-sha256=14260e4fb4c029977c9852cb5ba832c8beb075bed00e2edfa5c7c58c5780748c; output-bytes=410; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [ ] G6: port/timelog/T6.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T6
  EXPECT: TIMELOG OK T6
  EVIDENCE: pending

- [ ] G7: an Opus advisor reviewed this task's final diff and gate output: port/notes/T6/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T6 --owns-from port/tasks/T6-compare-tools/GATES.md
  EXPECT: REVIEW OK T6
  EVIDENCE: pending

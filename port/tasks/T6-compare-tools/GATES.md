# Gates: T6 Behaviour-diff tools, test fixtures and test checkers against the 1.21.1 original

OWNS: tools/port-helper/compare/**, tools/gametest/**, port/tasks/T6-compare-tools/**, port/timelog/T6.md, port/notes/T6/**

Scope: Tools that read the 1.21.1 original from git (52b2346) and the port tree, written before any porting so no porting task writes its own judge: `nbt-keys.mjs` (NBT keys per class), `codecs.mjs` (codec definitions, payload ids and directions; an `API-DIFF <row id>` mark must name the API-DELTA or api-differences row it covers), `interactions.mjs` (useItemOn/useWithoutItem branch tables), `ids.mjs` (registry ids, config keys, payload ids), `sprites.mjs` (GUI sprites moved to standalone textures, same bytes), `generated.mjs` (datagen output vs upstream generated data, with `tag-map.json` for `c:` -> `forge:` and the listed format rewrites), `upstream-fixes.mjs` (every upstream commit after 52b2346 classified, the six named SHAs required, existing test files unchanged, T22), and under `tools/gametest/`: `extract-fixtures.mjs` (block ids, block states, recipe ids, loot drops, NBT key sets, codec JSON, the 1.21.1 `c:` tag item sets from the NeoForge 21.1.238 and Minecraft 1.21.1 data, and the 1.20.1 item sets of each mapped tag from the Forge 47.4.x universal jar's `data/forge/tags` and the Minecraft 1.20.1 jar's `data/minecraft/tags` in the Gradle cache, resolved through nested tags), `check-gametests.mjs` (counts, coverage against the frozen port/tests/COVERAGE.md, planted-fault runs) and `check-modpack-log.mjs`. Port-shipped tags (where Forge 47 has no equivalent) use the `c:` namespace with 1.21.1's contents (Q10). Routing: any tag-map entry whose 1.20.1 item set is not exactly the 1.21.1 item set changes which items a recipe accepts, so it goes to `advisor` and then to the coordinator before it is written (R1, R7). Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate; Q10 answered (port-shipped tags use the `c:` namespace with 1.21.1's contents); download approved by the owner 2026-12-12 ("Yes, all three"): the NeoForge 21.1.238 and Minecraft 1.21.1 server jars, tag data only, fetched by this task when it runs. Model Sonnet / medium (R1), tier judgment, 1.25 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T6-compare-tools/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T6-compare-tools/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: no false alarms: on the unported tree (the upstream files just moved) nbt-keys, codecs, ids and sprites all pass
  CHECK: node tools/port-helper/compare/selftest.mjs --unported
  EXPECT: UNPORTED TREE OK 4 tools
  EVIDENCE: pending

- [ ] G2: planted faults: a renamed NBT key, a changed codec field name without API-DIFF, an API-DIFF mark naming no row, a missing interaction row, a renamed registry id, a changed sprite byte, a changed blockstate variant, an unmapped `c:` tag, an unclassified upstream commit, a missing named upstream SHA and an edited existing test file are each caught on temp copies
  CHECK: node tools/port-helper/compare/selftest.mjs --control
  EXPECT: CONTROL OK 11/11
  EVIDENCE: pending

- [ ] G3: tag-map.json maps every distinct `c:` tag in the upstream generated data and every `Tags.Items/Blocks/Fluids` constant in the upstream code (so `c:experience` too) to a 1.20.1 tag; the counts measured from git 52b2346 at check time must still be stage A's 36 tags and 21 constants; each entry is either mapped to a `forge:` or vanilla tag or put on the port-shipped `c:` list; every entry records whether its 1.20.1 item set (from the Forge 47.4.x and Minecraft 1.20.1 tag data) equals the 1.21.1 fixture restricted to items that exist in 1.20.1 (existence read from the Minecraft 1.20.1 data), lists the 1.21-only items it dropped, and each entry that is not equal names its advisor and coordinator ruling
  CHECK: node tools/port-helper/compare/generated.mjs --check-map --expect-generated-tags 36 --expect-code-constants 21
  EXPECT: /TAG MAP COMPLETE (\d+)\/\1, \d+ exact, \d+ ruled/
  EVIDENCE: pending

- [ ] G4: the fixtures are the 1.21.1 original's: re-extracting them from git 52b2346 and the two 1.21.1 data jars (sha256 recorded in the fixture header) reproduces tools/gametest/fixtures byte for byte
  CHECK: node tools/gametest/extract-fixtures.mjs --check
  EXPECT: FIXTURES MATCH 52b2346
  EVIDENCE: pending

- [ ] G5: planted faults: check-gametests fails on canned GameTest logs with one failed test, with fewer tests run than declared, with a COVERAGE.md name missing, and with the planted-fault run passing; check-modpack-log fails on a canned log with a `bibliocraft` ERROR line and one with a tag warning naming `bibliocraft`
  CHECK: node tools/gametest/check-gametests.mjs --control && node tools/gametest/check-modpack-log.mjs --control
  EXPECT: /CONTROL OK check-gametests 4\/4[\s\S]*CONTROL OK check-modpack-log 2\/2/
  EVIDENCE: pending

- [ ] G6: the extra controls catch, on temp copies, each declared-rewrite fault and normaliser fault (a changed blockstate variant, an unmapped `c:` tag, a tag entry differing in an item that exists on 1.20.1, a dropped 1.21-only item that is not listed, a recipe result left as `id`, an advancement item predicate left as a string, an advancement `#tag` written as an `items` list, `forge:conditions` on a recipe, a leftover result `components`, a wrong result count, a wrong `sends_telemetry_event`, a wrong `show_notification`, a `neoforge:` key left in a recipe, a required `minecraft:ominous_bottle` tag entry, `minecraft:crafter` left in a fancy_crafter recipe, another replacement than the dropper, an empty port-shipped tag, a component with no Seam Kit encoding, a dyed_color with show_in_tooltip false, a required {"id"} tag entry missing on 1.20.1, a full compare with a missing file and an extra file), the eleven hand-written golden pairs are accepted in every listed 1.20.1 form and refused in every listed wrong form, and a swapped codec field order, a payload registered in two directions and a coverage run over a failed log are each refused, and an unmarked vanished codec statement, a standalone vanished mark naming no upstream statement and an unmarked absent registry declaration are refused while a marked vanished statement and a marked absent declaration are accepted and listed, an item id derived behind a BCRegistries holder resolves, a vanished mark never serves as the mark of the statement below it, a vanished mark matching several upstream statements is refused, and an absent mark on a tag constant is refused (rulings R5-11 to R5-15, R5-18, R5-32, review of T8); a registration planted in a port-only owned file is refused whatever its form (a register call with a literal or computed id, on any receiver, a RegisterEvent handler, an item helper, a holder constructor, a DeferredRegister of its own), and so is one added to a twin file outside init/; the static scan does not see a registration inside a method body of an init/ twin, a lowercase field, a method reference or an id built by concatenation, and guards against mistakes in the forms it lists (rulings R5-41, R6-5, review of T8; the T17 runtime registry check is the complete one)
  CHECK: node tools/port-helper/compare/selftest.mjs --extra
  EXPECT: /CONTROL OK extra 58\/58/
  EVIDENCE: pending

- [ ] G7: port/timelog/T6.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T6
  EXPECT: TIMELOG OK T6
  EVIDENCE: pending

- [ ] G8: an Opus advisor reviewed this task's final diff and gate output: port/notes/T6/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T6 --owns-from port/tasks/T6-compare-tools/GATES.md
  EXPECT: REVIEW OK T6
  EVIDENCE: pending

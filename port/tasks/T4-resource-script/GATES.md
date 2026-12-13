# Gates: T4 Port helper: resource script (V6, L6, L1)

OWNS: tools/port-helper/resources/**, port/tasks/T4-resource-script/**, port/timelog/T4.md, port/notes/T4/**

Scope: A Node script that renames singular datapack folders to 1.20.1's plural ones (`recipe/`, `loot_table/`, `advancement/`, `tags/item`, `tags/block`; `tags/enchantment` stays singular), rewrites `neoforge:` keys and condition type ids to `forge:` (the recipe and advancement conditions key itself becomes plain `conditions`, the only key Forge 47 reads there; ruling R5-2) and `neoforge.mods.toml` to `mods.toml`, with a dry-run list; its `--check --tag-map` mode later proves the datagen output has no 1.21 shape left; a `c:` tag passes only when it is on `tag-map.json`'s port-shipped list (kept as `c:` with 1.21.1's contents, Q10); a `c:` tag mapped to `forge:` or vanilla, or one in neither the map nor the list, fails; `--check` judges `c:` tag definition files under `data/c/tags/` the same way as references (ruling on T4-6). Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate. Model Sonnet / medium (R1), tier mechanical, 0.4 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T4-resource-script/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [x] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T4-resource-script/GATES.md
  EXPECT: LINT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=767380ec1edbe17267de84b7e15123529fcd6210abddd8bbea5a6f87691219ee; exit=0; EXPECT=matched; output-sha256=48630b7361dd44ee870917b12c3d19b9d7bdea738aaca16bb04d4cab83b772d2; output-bytes=8; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G1: its dry run over the upstream generated data (git 52b2346) finds the folder moves, `neoforge:` key files and condition files in the numbers port/API-DELTA.md measured: the moves per folder (recipes, advancements, lootTables, tagsItem, tagsBlock; tagsEnchantment must not move) and in total (singularFolderFiles), and neoforgeKeyFiles, neoforgeConditions, neoforgeIntersection and copyComponents; it compares counts and prints the file lists
  CHECK: node tools/port-helper/resources/resources.mjs --dry-run --upstream 52b2346 --compare port/API-DELTA.md
  EXPECT: DRY RUN MATCHES API-DELTA
  EVIDENCE: automatic-evidence=v1; definition-sha256=320e567c2baef2f170384e74ecb81688a7dd60a8e6d8af88b0858e9ec893b9ff; exit=0; EXPECT=matched; output-sha256=7e90bbaa6c75235b2ae926b79a2000e5b26d869932e754cfc0fc81a1ab289d5d; output-bytes=3415; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G2: planted faults: `--check --tag-map <fixture map>` fails on a temp tree holding one singular folder, one `neoforge:` key, one `minecraft:copy_components`, one `#c:` tag that the map sends to `forge:`, and one `c:` tag that is in neither the map nor its port-shipped list (a leftover `c:` tag definition file under `data/c/tags/` of a mapped tag is also refused; the control checks it as a precondition and prints CONTROL FAILED if it passes); it passes on the converted tree, where a `c:` tag on the port-shipped list (Q10) and `tags/enchantment` stay
  CHECK: node tools/port-helper/resources/resources.mjs --control
  EXPECT: CONTROL OK 5/5
  EVIDENCE: automatic-evidence=v1; definition-sha256=b2e0b0b8a2466afcdf7ead3391deded571c5325d0a8de2e56293e255807a8ed7; exit=0; EXPECT=matched; output-sha256=74cbafe8a4d0504e1663637b7c35e7899b8485d8ce6f8be9348af4254b7af1d1; output-bytes=1640; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [ ] G3: port/timelog/T4.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T4
  EXPECT: TIMELOG OK T4
  EVIDENCE: pending

- [ ] G4: an Opus advisor reviewed this task's final diff and gate output: port/notes/T4/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T4 --owns-from port/tasks/T4-resource-script/GATES.md
  EXPECT: REVIEW OK T4
  EVIDENCE: pending

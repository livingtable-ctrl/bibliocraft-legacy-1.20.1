# Gates: T4 Port helper: resource script (V6, L6, L1)

OWNS: tools/port-helper/resources/**, port/tasks/T4-resource-script/**, port/timelog/T4.md, port/notes/T4/**

Scope: A Node script that renames singular datapack folders to 1.20.1's plural ones (`recipe/`, `loot_table/`, `advancement/`, `tags/item`, `tags/block`; `tags/enchantment` stays singular), rewrites `neoforge:` keys to `forge:` and `neoforge.mods.toml` to `mods.toml`, with a dry-run list; its `--check --tag-map` mode later proves the datagen output has no 1.21 shape left; a `c:` tag passes only when it is on `tag-map.json`'s port-shipped list (kept as `c:` with 1.21.1's contents, Q10); a `c:` tag mapped to `forge:` or vanilla, or one in neither the map nor the list, fails. Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate. Model Sonnet / medium (R1), tier mechanical, 0.4 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T4-resource-script/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T4-resource-script/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: its dry run over the upstream generated data (git 52b2346) lists exactly the folder moves and `neoforge:` key files that port/API-DELTA.md measured (singularFolderFiles, neoforgeKeyFiles)
  CHECK: node tools/port-helper/resources/resources.mjs --dry-run --upstream 52b2346 --compare port/API-DELTA.md
  EXPECT: DRY RUN MATCHES API-DELTA
  EVIDENCE: pending

- [ ] G2: planted faults: `--check --tag-map <fixture map>` fails on a temp tree holding one singular folder, one `neoforge:` key, one `minecraft:copy_components`, one `#c:` tag that the map sends to `forge:`, and one `c:` tag that is in neither the map nor its port-shipped list; it passes on the converted tree, where a `c:` tag on the port-shipped list (Q10) and `tags/enchantment` stay
  CHECK: node tools/port-helper/resources/resources.mjs --control
  EXPECT: CONTROL OK 5/5
  EVIDENCE: pending

- [ ] G3: port/timelog/T4.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T4
  EXPECT: TIMELOG OK T4
  EVIDENCE: pending

- [ ] G4: an Opus advisor reviewed this task's final diff and gate output: port/notes/T4/review.md names the reviewed commit (still HEAD for the owned paths), quotes the verdict, and every finding has a fix commit or an accepted ruling
  CHECK: node tools/infra/check-review.mjs --task T4 --owns-from port/tasks/T4-resource-script/GATES.md
  EXPECT: REVIEW OK T4
  EVIDENCE: pending

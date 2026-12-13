# Gates: T7 Apply the port helper to the whole tree

OWNS: forge/src/**, port/tasks/T7-helper-sweep/**, port/timelog/T7.md, port/notes/T7/**

Scope: Run the rewrite script (`--apply`) over `forge/src/**` and the resource check over the hand-made resource folder (312 files; the datagen output in forge/src/main/generated is T16's and is not touched, ruling R5-23); change nothing else. Record a baseline of javac errors per file for the porting waves, and time every rule in `port/timelog/T7.md`. Stage B, wave 2. Needs: T1-T6. Model Sonnet / medium (R1), tier mechanical, 0.75 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T7-helper-sweep/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T7-helper-sweep/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: no Seam-Kit-covered 1.21 import or K3/K4 constant is left anywhere in forge/src: the rewrite script finds nothing left to change (exit 0; it exits 1 when a change is pending, planted in the audit control)
  CHECK: node tools/port-helper/rewrite/rewrite.mjs forge/src --check
  EXPECT: /DRY RUN \(nothing written; --apply writes\): 0\/\d+ files changed; K1 0, K3 0, K4 0/
  EVIDENCE: pending

- [ ] G2: the hand-made resources (forge/src/main/resources, 312 files, no data/ folder: the datapack JSON is forge/src/main/generated, which T16 regenerates and judges) have META-INF/mods.toml and no neoforge.mods.toml, no `neoforge:` key in any file, searched as raw bytes (a .bbmodel or a Latin-1 .cfg too), none of the 13 singular datapack folders resources.mjs knows (recipe, loot_table, advancement, tags/item and tags/block, and structure, function, predicate, item_modifier, tags/fluid, tags/entity_type, tags/game_event, tags/function), and the check never passes on an empty folder (planted in the audit control; on forge/src/main/generated the same check refuses 4026 times)
  CHECK: node port/tasks/T7-helper-sweep/audit.mjs --resources forge/src/main/resources
  EXPECT: /RESOURCES OK \d{3,} files, \d+ text files read/
  EVIDENCE: pending

- [ ] G3: the sweep changed only what the port helper's rules change: every Java file of forge/src that differs from 52b2346 equals, byte for byte, what tools/port-helper/rewrite/engine.mjs produces on the upstream text (so an edited, deleted, duplicated or moved line, a stray carriage return and an upstream file that is not valid UTF-8 are refused), no resource, added file or deleted file differs, T1's replaced files and its two added files are byte-identical to the task base 6791610c and none of them is deleted (a leading BOM counts as part of the file), and forge/src has no uncommitted change (the audit judges the committed blobs, not the working tree)
  CHECK: node port/tasks/T7-helper-sweep/audit.mjs 52b2346 --base 6791610c
  EXPECT: /AUDIT OK \d+ files, \d+ Java files changed, \d+ changed lines, every one produced by the rules/
  EVIDENCE: pending

- [ ] G4: planted faults: the audit control fails on one changed non-import line, one added line, an added file, a changed resource line, a deleted file, a deleted, a duplicated and a moved line the rules rewrote, an uncommitted edit under forge/src, a CRLF in an LF file, an upstream file that is not valid UTF-8 changed, an edited mods.toml, a deleted mods.toml, a swept file whose leading BOM was stripped (and one with the BOM kept passes), an unknown revision, and the G1 and G2 checks fail on a pending K4 constant, an empty resource folder, a missing mods.toml, a neoforge.mods.toml, a singular datapack folder, a tags/entity_type folder, a `neoforge:` key in a .bbmodel and one in a Latin-1 .cfg (25 cases); the mutation sweep removes each of the 14 marked conditions and every mutant must make the control fail
  CHECK: node port/tasks/T7-helper-sweep/audit.mjs --control && node tools/infra/mutation-sweep.mjs port/tasks/T7-helper-sweep/audit.mjs --expect 14
  EXPECT: /CONTROL OK audit 25\/25[\s\S]*MUTATION SWEEP OK 14\/14 mutants caught/
  EVIDENCE: pending

- [ ] G5: a baseline of javac errors per file, in every source set (main, api, data and test, each compile task really ran), is recorded in port/notes/T7/baseline-errors.txt from a real compile run
  CHECK: node tools/run-gradle.mjs --task T7 --quiet --allow-fail :forge:compileJava :forge:compileApiJava :forge:compileDataJava :forge:compileTestJava && node tools/owned-errors.mjs --task T7 --all-source-sets --baseline port/notes/T7/baseline-errors.txt
  EXPECT: /BASELINE RECORDED \d+ errors in \d+ files/
  EVIDENCE: pending

- [ ] G6: port/timelog/T7.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T7
  EXPECT: TIMELOG OK T7
  EVIDENCE: pending

- [ ] G7: an Opus advisor reviewed this task's final diff and gate output: port/notes/T7/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T7 --owns-from port/tasks/T7-helper-sweep/GATES.md
  EXPECT: REVIEW OK T7
  EVIDENCE: pending

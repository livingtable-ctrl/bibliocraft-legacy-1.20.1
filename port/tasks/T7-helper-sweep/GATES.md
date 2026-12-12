# Gates: T7 Apply the port helper to the whole tree

OWNS: forge/src/**, port/tasks/T7-helper-sweep/**, port/timelog/T7.md, port/notes/T7/**

Scope: Run the rewrite script (`--apply`) over `forge/src/**` and the resource script over the 310 hand-made resource files; change nothing else. Record a baseline of javac errors per file for the porting waves, and time every rule in `port/timelog/T7.md`. Stage B, wave 2. Needs: T1-T6. Model Sonnet / medium (R1), tier mechanical, 0.75 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T7-helper-sweep/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T7-helper-sweep/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: no Seam-Kit-covered 1.21 import or K3/K4 constant is left anywhere in forge/src
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --verify forge/src
  EXPECT: REWRITE CLEAN
  EVIDENCE: pending

- [ ] G2: the hand-made resources have no singular datapack folder and no `neoforge:` key left
  CHECK: node tools/port-helper/resources/resources.mjs --check forge/src/main/resources --tag-map tools/port-helper/compare/tag-map.json
  EXPECT: RESOURCES CLEAN
  EVIDENCE: pending

- [ ] G3: the sweep changed only import lines, K3/K4 constants and resource paths/keys: every changed line against 52b2346 is one of those
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --audit 52b2346
  EXPECT: AUDIT OK
  EVIDENCE: pending

- [ ] G4: planted fault: the audit fails on a temp copy where one non-import line was also changed
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --audit 52b2346 --control
  EXPECT: CONTROL OK audit
  EVIDENCE: pending

- [ ] G5: a baseline of javac errors per file is recorded in port/notes/T7/baseline-errors.txt from a real compile run
  CHECK: node tools/run-gradle.mjs --task T7 --allow-fail :forge:compileJava && node tools/owned-errors.mjs --task T7 --baseline port/notes/T7/baseline-errors.txt
  EXPECT: /BASELINE RECORDED \d+ errors in \d+ files/
  EVIDENCE: pending

- [ ] G6: port/timelog/T7.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T7
  EXPECT: TIMELOG OK T7
  EVIDENCE: pending

- [ ] G7: an Opus advisor reviewed this task's final diff and gate output: port/notes/T7/review.md names the reviewed commit (still HEAD for the owned paths), quotes the verdict, and every finding has a fix commit or an accepted ruling
  CHECK: node tools/infra/check-review.mjs --task T7 --owns-from port/tasks/T7-helper-sweep/GATES.md
  EXPECT: REVIEW OK T7
  EVIDENCE: pending

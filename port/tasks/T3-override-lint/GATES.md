# Gates: T3 Port helper: silent-override lint and 1.21 residue scanner

OWNS: tools/port-helper/lint/**, port/tasks/T3-override-lint/**, port/timelog/T3.md, port/notes/T3/**

Scope: Two Node checks used by every porting task and by CI: `silent-override.mjs` fails on any method with a 1.21 signature (API-DELTA rows AD-S2, AD-S3, AD-I1, AD-C5, AD-O1 to AD-O6, AD-T2) that 1.20.1 would compile as a new, never-called method; `residue.mjs` fails on any 1.21-only identifier from API-DELTA.md left in the given files. Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate. Model Sonnet / medium (R1), tier mechanical, 0.4 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T3-override-lint/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T3-override-lint/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: planted faults: each 1.21 signature from the lint list, written without @Override in a temp file, is flagged; the same methods with 1.20.1 signatures and @Override are not
  CHECK: node tools/port-helper/lint/silent-override.mjs --control
  EXPECT: /CONTROL OK \d+\/\d+ signatures/
  EVIDENCE: pending

- [ ] G2: planted faults: each residue pattern planted in a temp file is flagged, and a clean 1.20.1 file passes
  CHECK: node tools/port-helper/lint/residue.mjs --control
  EXPECT: /CONTROL OK \d+\/\d+ patterns/
  EVIDENCE: pending

- [ ] G3: run on the upstream tree (git 52b2346), the residue scanner's per-pattern file and match counts equal the measured rows of port/API-DELTA.md
  CHECK: node tools/port-helper/lint/residue.mjs --upstream 52b2346 --compare port/API-DELTA.md
  EXPECT: RESIDUE COUNTS MATCH API-DELTA
  EVIDENCE: pending

- [ ] G4: port/timelog/T3.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T3
  EXPECT: TIMELOG OK T3
  EVIDENCE: pending

- [ ] G5: an Opus advisor reviewed this task's final diff and gate output: port/notes/T3/review.md names the reviewed commit (still HEAD for the owned paths), quotes the verdict, and every finding has a fix commit or an accepted ruling
  CHECK: node tools/infra/check-review.mjs --task T3 --owns-from port/tasks/T3-override-lint/GATES.md
  EXPECT: REVIEW OK T3
  EVIDENCE: pending

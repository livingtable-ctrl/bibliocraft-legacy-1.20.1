# Gates: T21 Stage D: TIMELOG review and the codemod decision

OWNS: port/reports/codemod-decision.md, port/tasks/T21-codemod-decision/**, port/timelog/T21.md, port/notes/T21/**

Scope: Aggregate the time log, total the minutes of mechanical editing the helper did not cover, apply the codemod report's trigger (build codemod v1 only above 3 pd, or with five more committed NeoForge-source ports), and write the recommendation for the coordinator. The figures live only in the time-log figures block that `timelog.mjs report --print` writes; the prose cites that block and restates no minutes, person-days or trigger result (ruling R5-6; the coordinator checks this when it verifies T21, since report --check reads only the block). Stage D, wave 9. Needs: T18 (all porting timelogs final). Model Opus / medium (R1), tier judgment, 0.25 pd, claims: none. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T21-codemod-decision/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T21-codemod-decision/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the time-log figures block of port/reports/codemod-decision.md (written by `report --print`) equals what the time log gives (minutes per rule, helper-uncovered mechanical minutes, person-days, the time-log trigger result)
  CHECK: node tools/port-helper/timelog/timelog.mjs report --check port/reports/codemod-decision.md
  EXPECT: REPORT MATCHES TIMELOG
  EVIDENCE: pending

- [ ] G2: planted fault: the report check fails on a temp copy of the decision where the helper-uncovered minutes were changed by one
  CHECK: node tools/port-helper/timelog/timelog.mjs report --check port/reports/codemod-decision.md --plant
  EXPECT: PLANTED CAUGHT
  EVIDENCE: pending

- [ ] G3: port/timelog/T21.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T21
  EXPECT: TIMELOG OK T21
  EVIDENCE: pending

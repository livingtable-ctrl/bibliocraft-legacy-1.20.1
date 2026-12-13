# Gates: T5 Port helper: per-rule time log

OWNS: tools/port-helper/timelog/**, port/TIMELOG.md, port/tasks/T5-timelog/**, port/timelog/T5.md, port/notes/T5/**

Scope: One file per task, `port/timelog/T<n>.md`: one line per work session with date, rule id (the codemod report's K1-K9, V1-V12, L1-L8, X1, or OTHER with a note), minutes, sites, and who did the edit (helper / javac-led / hand). `timelog.mjs` checks a task's file, aggregates all of them into `port/TIMELOG.md`, and reports minutes per rule for the codemod decision (T21). `timelog.mjs report --check <decision.md> [--plant]` (ruling R5-4) compares the time-log figures block of T21's decision with the log: minutes per rule, helper-uncovered mechanical minutes (log lines whose rule has the verdict Blind or Review in the codemod report's rule catalogue, read at check time, and whose who is javac-led or hand; Manual and OTHER are not mechanical), person-days at 360 minutes, and the time-log trigger (met only above 1080 minutes); `--print` writes the block, whose format is in the header of `report.mjs`. Stage B, wave 1. Needs: T1. Model Sonnet / medium (R1), tier mechanical, 0.15 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T5-timelog/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T5-timelog/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the accepted rule ids are exactly the rule catalogue of reports/Codemod for 1.21 to 1.20.1 changes.md (read from the report at check time) plus OTHER
  CHECK: node tools/port-helper/timelog/timelog.mjs rules --from "../../../reports/Codemod for 1.21 to 1.20.1 changes.md"
  EXPECT: RULES MATCH REPORT
  EVIDENCE: pending

- [ ] G2: planted faults: an unknown rule id, a line without minutes, and a line for a task that does not exist are each refused
  CHECK: node tools/port-helper/timelog/timelog.mjs --control
  EXPECT: CONTROL OK 3/3
  EVIDENCE: pending

- [ ] G3: aggregation is deterministic: port/TIMELOG.md equals what `aggregate` builds from port/timelog/*.md
  CHECK: node tools/port-helper/timelog/timelog.mjs aggregate --check
  EXPECT: AGGREGATE OK
  EVIDENCE: pending

- [ ] G4: planted faults in the report check: the uncovered minutes changed by one, and a rule-verdict mix-up (a Manual rule read as Blind), are each caught, while the right figures match
  CHECK: node tools/port-helper/timelog/timelog.mjs report --control
  EXPECT: CONTROL OK 3/3
  EVIDENCE: pending

- [ ] G5: port/timelog/T5.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T5
  EXPECT: TIMELOG OK T5
  EVIDENCE: pending

- [ ] G6: an Opus advisor reviewed this task's final diff and gate output: port/notes/T5/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T5 --owns-from port/tasks/T5-timelog/GATES.md
  EXPECT: REVIEW OK T5
  EVIDENCE: pending

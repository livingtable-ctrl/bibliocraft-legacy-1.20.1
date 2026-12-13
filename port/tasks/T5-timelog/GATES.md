# Gates: T5 Port helper: per-rule time log

OWNS: tools/port-helper/timelog/**, port/TIMELOG.md, port/tasks/T5-timelog/**, port/timelog/T5.md, port/notes/T5/**

Scope: One file per task, `port/timelog/T<n>.md`: one line per work session with date, rule id (the codemod report's K1-K9, V1-V12, L1-L8, X1, or OTHER with a note), minutes, sites, and who did the edit (helper / javac-led / hand). `timelog.mjs` checks a task's file, aggregates all of them into `port/TIMELOG.md`, and reports minutes per rule for the codemod decision (T21). `timelog.mjs report --check <decision.md> [--plant]` (ruling R5-4) compares the time-log figures block of T21's decision with the log: minutes per rule, helper-uncovered mechanical minutes (log lines whose rule has the verdict Blind or Review in the codemod report's rule catalogue, read at check time, and whose who is javac-led or hand; Manual and OTHER are not mechanical), person-days at 360 minutes, and the time-log trigger (met only above 1080 minutes); `--print` writes the block, whose format is in the header of `report.mjs`. Stage B, wave 1. Needs: T1. Model Sonnet / medium (R1), tier mechanical, 0.15 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T5-timelog/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [x] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T5-timelog/GATES.md
  EXPECT: LINT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=a3d9833f4068e342735c8d93072fd0389a961dc59544ec197935b21eab072e9a; exit=0; EXPECT=matched; output-sha256=48630b7361dd44ee870917b12c3d19b9d7bdea738aaca16bb04d4cab83b772d2; output-bytes=8; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G1: the accepted rule ids are exactly the rule catalogue of reports/Codemod for 1.21 to 1.20.1 changes.md (read from the report at check time) plus OTHER
  CHECK: node tools/port-helper/timelog/timelog.mjs rules --from "../../../reports/Codemod for 1.21 to 1.20.1 changes.md"
  EXPECT: RULES MATCH REPORT
  EVIDENCE: automatic-evidence=v1; definition-sha256=e0a570087c6051726141aa07d4a4e0523f7be20dfa8d3271b5a115f8b98a0744; exit=0; EXPECT=matched; output-sha256=7452d6ed2c706d735375d2740b7e61bd4100544cba0d749e35df77fda709c890; output-bytes=36; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G2: planted faults: an unknown rule id, a line without minutes, and a line for a task that does not exist are each refused
  CHECK: node tools/port-helper/timelog/timelog.mjs --control
  EXPECT: CONTROL OK 3/3
  EVIDENCE: automatic-evidence=v1; definition-sha256=63fb99ac69cd4830a8d9ae3b451a2cac76696d2033b72bafc25f7c7b9548f8bb; exit=0; EXPECT=matched; output-sha256=d0020755eda5d8adaefbca2ed43b628088d14c3056842df8e111ea1138ad1cf3; output-bytes=676; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G3: aggregation is deterministic: port/TIMELOG.md equals what `aggregate` builds from port/timelog/*.md
  CHECK: node tools/port-helper/timelog/timelog.mjs aggregate --check
  EXPECT: AGGREGATE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=f705f2c694637853e64cd2df4e725b2c956093ad453b03b2e5d1e0d0b08d55f1; exit=0; EXPECT=matched; output-sha256=77a37bfb642de8062f95d42649364d962fefffb633fc06a5b5045c450df19308; output-bytes=13; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G4: planted faults in the report check: the uncovered minutes changed by one, and a rule-verdict mix-up (a Manual rule read as Blind), are each caught, while the right figures match
  CHECK: node tools/port-helper/timelog/timelog.mjs report --control
  EXPECT: CONTROL OK 3/3
  EVIDENCE: automatic-evidence=v1; definition-sha256=2372fceb586302687c051a4188d40858c85c0cc85c6aabb74ebfb1d080411968; exit=0; EXPECT=matched; output-sha256=bbe3c35f2da9c206fb2877211936b3165058957efa54bf0c1344f2734c5a68f2; output-bytes=345; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G5: port/timelog/T5.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T5
  EXPECT: TIMELOG OK T5
  EVIDENCE: automatic-evidence=v1; definition-sha256=25cbe343ecefeb9866ba5cf8349b6adc40fc737f44962f7128ce40ee20e3ed97; exit=0; EXPECT=matched; output-sha256=bbbd5ab8452cc4b1c168564cbb916d6e115e9545e0626ef6b6957c2bd7ecb327; output-bytes=35; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G6: an Opus advisor reviewed this task's final diff and gate output: port/notes/T5/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T5 --owns-from port/tasks/T5-timelog/GATES.md
  EXPECT: REVIEW OK T5
  EVIDENCE: automatic-evidence=v1; definition-sha256=d1e9ea7a2dae5d0b96d4f9e6fcdf83f931bbd81e3531bf903afec82a49ded310; exit=0; EXPECT=matched; output-sha256=b963b8ad0ee42860430cf02e2c8b98b04d3d694137efad6828f786aa0389e351; output-bytes=13; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

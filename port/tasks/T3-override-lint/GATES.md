# Gates: T3 Port helper: silent-override lint and 1.21 residue scanner

OWNS: tools/port-helper/lint/**, port/tasks/T3-override-lint/**, port/timelog/T3.md, port/notes/T3/**

Scope: Two Node checks used by every porting task and by CI: `silent-override.mjs` fails on any method with a 1.21 signature (API-DELTA rows AD-S2, AD-S3, AD-I1, AD-C5, AD-O1 to AD-O6, AD-T2, and AD-G3, AD-G4, AD-G8 by ruling R5-1) that 1.20.1 would compile as a new, never-called method; `residue.mjs` fails on any 1.21-only identifier from API-DELTA.md left in the given files. Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate. Model Sonnet / medium (R1), tier mechanical, 0.4 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T3-override-lint/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [x] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T3-override-lint/GATES.md
  EXPECT: LINT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=cd2a5fa91052cb50b5a3afd3db5ba15f6826729ccd54228b5e28d53970fcf06a; exit=0; EXPECT=matched; output-sha256=48630b7361dd44ee870917b12c3d19b9d7bdea738aaca16bb04d4cab83b772d2; output-bytes=8; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G1: planted faults: each 1.21 signature from the lint list, written without @Override in a temp file, is flagged; the same methods with 1.20.1 signatures and @Override are not
  CHECK: node tools/port-helper/lint/silent-override.mjs --control
  EXPECT: /CONTROL OK \d+\/\d+ signatures/
  EVIDENCE: automatic-evidence=v1; definition-sha256=0798223a621bc3f06e7408636fe1e2eef885f9cc555109e05b786851935710ba; exit=0; EXPECT=matched; output-sha256=9a18ffee2f691f4bcfbced71c6947331640a08ff8afa28da27768872e4dcb9cb; output-bytes=4825; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G2: planted faults: each residue pattern planted in a temp file is flagged, and a clean 1.20.1 file passes
  CHECK: node tools/port-helper/lint/residue.mjs --control
  EXPECT: /CONTROL OK \d+\/\d+ patterns/
  EVIDENCE: automatic-evidence=v1; definition-sha256=ed44c0b9893f90a41cec59a6c668bf106709a3b8b79c160c097759dd62adbfa1; exit=0; EXPECT=matched; output-sha256=2d1414ec00461deea783ea5db06341b3c0ce21d6585f15c277280258efdc19a3; output-bytes=11499; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G3: run on the upstream tree (git 52b2346), the residue scanner's per-pattern file and match counts equal the measured rows of port/API-DELTA.md
  CHECK: node tools/port-helper/lint/residue.mjs --upstream 52b2346 --compare port/API-DELTA.md
  EXPECT: RESIDUE COUNTS MATCH API-DELTA
  EVIDENCE: automatic-evidence=v1; definition-sha256=4f039d85ee599322d8adf2912fbd7014f371494f28f679efafd5ea1447ee1e54; exit=0; EXPECT=matched; output-sha256=1dd72a75add9b15baea0368db12e2b62ea688d00bb496a408e687936d73e674b; output-bytes=7775; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G4: port/timelog/T3.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T3
  EXPECT: TIMELOG OK T3
  EVIDENCE: automatic-evidence=v1; definition-sha256=7a508047c6a97ac0d92e900926c3f65d82b5ae594d8d684cb101975e82c88435; exit=0; EXPECT=matched; output-sha256=f1a28e64ab4bcfe18a17ad797eb81f6813daaf8e7cc808f0130ab8bf148191db; output-bytes=35; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [ ] G5: an Opus advisor reviewed this task's final diff and gate output: port/notes/T3/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T3 --owns-from port/tasks/T3-override-lint/GATES.md
  EXPECT: REVIEW OK T3
  EVIDENCE: pending

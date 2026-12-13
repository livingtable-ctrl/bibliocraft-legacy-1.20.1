# Hand-over Bibliocraft T1 -> next T1 chat (local_ba7ff9f3-7ff2-4f0a-be11-8679872b75f8; written 2026-12-12)

## FINAL (read this block first)
The owner asked to finish the third review's fixes and then stop. HEAD at the time of writing is 31c43f79 (local, not pushed; see git log for newer). The full T1 reverify at ebb2525a shows G0-G20 PASS (G4 and G8 Gradle gates included); G21 waits on T5's timelog.mjs, and G22 waits on port/notes/T1/review.md. Evidence is redacted (REDACTION OK 22 ledgers).

## LIVE STATE
- Claims: GRADLE: FREE (released by the coordinator; not granted to T1).
- Commits (each with the owner's yes): 0ddab0d2, 9c74de80, 5d963150, 4fc676b9, 1b754e9d, 77af2875, ebb2525a, 282f5d69, e75ad288, 31c43f79.
- Ledger hashes (first 12, after r6): T1 ledger 575ac2a77781, LEDGER-SHAS 297a2ff5d9c9, make-ledgers c7015313f488 (r7 will change them).
- check-ci has 31 marked conditions at HEAD (33 after r7), check-review 28, accepted-by-design list at the top of tools/infra/check-ci.mjs.

## OWED
- By the owner: yes for each commit, for creating the public repo livingtable-ctrl/bibliocraft-legacy-1.20.1 (gh is not installed; pick a creation method) and for each push.

## RULINGS
R13-a..R13-k (review-note format, env overrides, check-ci), R23 (Critical..Info levels; Info = crafted input in internal tools, accepted by design).

## WHERE I STOPPED
1. The review of 31c43f79 found F1 and F2 (Medium: run-gradle option names, the compile-errors switch in CI) and F3-F6 (Low). Fixes are in tools/run-gradle.mjs, tools/infra/check-ci.mjs (33 markers), tools/infra/check-review.mjs, forge/build.gradle and port/notes/T1/proposed-gate-changes-r7.md; the coordinator applies r7 after a focused Opus review. Then commit, reverify (GRADLE grant for G4 and G8), a fresh review, and port/notes/T1/review.md.
2. Get a fresh Opus advisor review of HEAD under R23 (ledger texts truthful, Gradle gates too). Fix Critical/High/Medium, one polish round for Low.
3. Write port/notes/T1/review.md in the closed format (final verdict CLEAN or LOW-ONLY, every finding FIXED or ACCEPTED, R13-a cited for the local path scan); run node tools/infra/check-review.mjs --task T1 --owns-from port/tasks/T1-bootstrap/GATES.md; reverify G22; commit.
4. With the owner's yes: create the repo, run scan-paths --history, push, send the coordinator the push notice.
5. Info for later: measure check-jar on the real jar at T18/T20 (public method vs private Minecraft method); T16 confirms the dropped Gallery mod; seamkit [0.1,0.2) and the jarJar pin are proven only at T18; CI is red until T3 adds silent-override.mjs and residue.mjs and T18 passes Build.
Processes: none running (the reverify and its Gradle daemons were started by run-gradle and have ended).

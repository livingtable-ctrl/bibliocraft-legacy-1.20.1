Reviewed commit: 66bb703c
Reviewer: Opus advisor, three rounds plus a scoped check
Verdict: LOW-ONLY
Info: Round 1 reviewed edeb5322; its main issue (the two-phase use dispatch of 1.21.1 lost in the merged use) was fixed in 0c4f25f1, and the capability check gap was fixed in 17335bf9.
Info: Round 2 reviewed 5046bc06; the issues were in tools/run-gradle.mjs (a control that caught its mutant only by accident, and an unawaited log end); fixed in 6d637596.
Info: Round 3 reviewed 6d637596; the Java side was clean, one gap remained in tools/run-gradle.mjs (the end flush of an unterminated last line was untested), fixed in d6b03339.
Info: The scoped check of d6b03339 found nothing to fix: the mutation sweep is 4/4, the control is 6/6, and the polling stub cannot give a false pass or hang.
Info: Rulings applied: Coordinator 6 R6-8 (levels confirmed, an unbounded tail buffer in run-gradle is accepted by design and listed in its header, commit 66bb703c).
Info: No test or gate was weakened; the run-gradle control grew from 5 to 6 cases and its marked conditions from 2 to 4 through coordinator batches O and Q.
Info: A DFU getOrThrow failure throws a RuntimeException that nothing catches; this is a note and matches the upstream behaviour.
Findings:
- F1 (Low) [found 6d637596]: the flush at close of an unterminated last line in tools/run-gradle.mjs was untested (a mutant deleting it survived) | ACCEPTED ruling: Coordinator 6 R6-8, fixed in d6b03339 in tools/run-gradle.mjs (sanctioned for T9 by R5-39; outside check-review's owned paths; fix verified by the coordinator's control run, 6/6 and sweep 4/4)
- F2 (Low) [found edeb5322]: the capability check did not stop a subclass getCapability from handing out ITEM_HANDLER | FIXED 17335bf9
- F3 (Low) [found edeb5322]: getDayDuration returns 24000 because Forge 1.20.1 has no Level#getDayTimePerTick | ACCEPTED ruling: Coordinator 5 R5-34, Forge 1.20.1 has no Level#getDayTimePerTick (Seam Kit api-differences: no equivalent), so getDayDuration returns 24000, identical to 1.21.1 whenever upstream's factor is -1 (no mod or dimension changing day speed)

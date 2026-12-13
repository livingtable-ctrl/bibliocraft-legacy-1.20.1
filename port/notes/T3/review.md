Reviewed commit: 97fc1afb
Reviewer: Opus advisor (fresh full review of 4c7cfd8a), later fix commit scope-checked by the task chat
Verdict: LOW-ONLY
Info: the last full review (round 4) covered 4c7cfd8a; the later commits are d24e8b35 (javap note), 7be59efe (round-4 fixes: documentation, wording, one exact-line control), the merge of 1.20.1 (T2) and 97fc1afb (gate-text batch D from the coordinator, ruling R18, plus PLAN.md and LEDGER-SHAS.txt)
Info: the earlier rounds covered 80a6af59, 1d718ff3 and 4f9a2dee; each had its findings fixed (fix commits 1d718ff3, 4f9a2dee, 4c7cfd8a; rounds 1 to 3 are in the commit messages and coordination/reviews), and after round 3 the owner chose the simpler design (ruling R5-19)
Info: the reviewer re-ran the three gate commands at 4c7cfd8a; the output byte counts and sha256 values equal the ledger evidence; no gate text changed in the round-4 commits
Info: scanner counts are 42 rows scanned (19 with the measuring regex, 23 narrowed) and 26 rows not scanned with a printed reason; the three 1.21 argument forms of R5-19 were checked with javap (port/notes/T3/argument-forms.md)
Info: after R5-19 nothing flags an un-annotated serializeNBT or deserializeNBT with a provider argument declared in a subclass of a Forge INBTSerializable implementer; upstream 52b2346 declares no such method (git grep for declarations of serializeNBT and deserializeNBT finds none), S5 is outside the R5-1 lint list, and only crafted input could reach it
Info: the scanner run over Seam Kit's 40 Bibliocraft files written for 1.20.1 gave 44 hits, all inside API-DIFF comments and none in code

Findings:
- F1 (Low) [found 4c7cfd8a]: C4 and L9 flag ComponentPath#component() and Structure.simpleCodec( | FIXED 7be59efe
- F2 (Low) [found 4c7cfd8a]: the controls did not check reported line numbers | FIXED 7be59efe
- F3 (Low) [found 4c7cfd8a]: LEGAL_UPSTREAM wording and the CLEAN label said legal only | FIXED 7be59efe
- F4 (Low) [found 4c7cfd8a]: PLAN.md mark rule still allows the section-heading form for names a scanned row covers | ACCEPTED ruling: Coordinator 5 R5-16, PLAN.md text in batch D

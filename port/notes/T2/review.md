Reviewed commit: d0ccb797
Reviewer: Opus advisor, two rounds: a full design review, then a scoped check of the polish round
Verdict: LOW-ONLY
Info: Excluded from the golden comparison by design: the K2 Components, K7 Payloads and K8 SeamImplicitComponents imports (printed with their count).
Info: After the scoped check came the fixes of its findings and a header comment that lists the selftest cases; the fixes were verified by the gate runs and new selftest cases, not by a third review.
Info: An import name with whitespace or a comment inside it is skipped with a warning; a non-UTF-8 file is left alone; both need unusual input.
Info: The error scrubber does not catch Git Bash style paths, lowercase drive letters or short 8.3 paths; only an unusual error text could carry one.
Info: A qualifier with a space after its dot is both rewritten and reported; that needs deliberately odd spacing.

Findings:
- F1 (Low) [found e4b24210]: some import and reference forms (nested K1 import, static wildcard, method reference, fully qualified names) were missed with no warning | FIXED 7485d3b9
- F2 (Low) [found e4b24210]: K3 rows did not allow whitespace around the dot, so a line-broken constant got a false needs-a-person warning | FIXED 7485d3b9
- F3 (Low) [found e4b24210]: excerpt imports were compared by containment while the gate says exactly | FIXED 7485d3b9
- F4 (Low) [found e4b24210]: a K line without an API-DIFF marker was never checked for an excerpt | FIXED 7485d3b9
- F5 (Low) [found e4b24210]: a copy wrongly labelled a support stub would drop out of the golden count silently | FIXED 7485d3b9
- F6 (Low) [found e4b24210]: the golden mutations checked only the exit code, not that a failure line names the file | FIXED 7485d3b9
- F7 (Low) [found e4b24210]: the error text could echo an absolute path from a Node error | FIXED 7485d3b9
- F8 (Low) [found 7485d3b9]: the fully qualified K1 name warning had a doubly escaped pattern and could never fire | FIXED 95fe4974
- F9 (Low) [found 7485d3b9]: a wildcard import of nested types and a static wildcard of ResourceLocation were silent | FIXED 95fe4974
- F10 (Low) [found 7485d3b9]: the UTF-8 decode dropped a leading BOM on --apply, against the README | FIXED 95fe4974
- F11 (Low) [found 7485d3b9]: the README described the old excerpt and marker rules | FIXED 95fe4974

Reviewed commit: dd778bd1
Reviewer: Opus advisor (fresh full review of 71d2f5dd), polish commits scope-checked by the same reviewer
Verdict: LOW-ONLY
Info: round one reviewed 5f7aceed and raised twelve items, six of them needing a fresh review; all were fixed in a513702d and the fresh full review of 71d2f5dd confirmed each fix and ran 30 mutations of the script, all caught by the control or G1
Info: the only commits after the last full review are 570dfb1d and 68fe88da, the polish rounds of its items, plus evidence refreshes and ledger text copies; after them 502a3dc1 (merge of 1.20.1) and dd778bd1 (ledger text copies of batch B) changed only ledgers, the time log aggregate and merged files of other tasks
Info: check does not cover recipe result id, advancement string item predicates, recipe data_components or the dyeable tag file; by design, T16 rewrites them and its G4 compare (generated.mjs) catches any undeclared difference
Info: the conditions key folder match is not tied to the first data folder of a path; nested data folders need crafted input; accepted by design
Info: loadTagMap refusals for malformed ids and the empty map, the empty-folder cleanup, a case-insensitive destination conflict on Windows and a bare copy_components key have no own control case; they fail safe or need crafted input
Info: the Forge 47.4.10 source citations for the conditions key are in port/notes/T4/conditions-evidence.md

Findings:
- F1 (Low) [found 71d2f5dd]: the conditions key was rewritten in every file though Forge 47 reads it only in recipes and advancements | FIXED 570dfb1d
- F2 (Low) [found 71d2f5dd]: header said check fails on any shape listed above, including the list of shapes it does not cover | FIXED 570dfb1d
- F3 (Low) [found 570dfb1d]: header and dry run label did not state the folder limit of the conditions key rewrite | FIXED 68fe88da

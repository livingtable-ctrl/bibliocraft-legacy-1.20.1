Reviewed commit: f37d187f
Reviewer: Opus advisor (final full review of f9895d66, scoped check of 75bfb16d); the later commit 077b4f62 holds the polish of that scoped check, whose only change is the id fixture and one control
Verdict: LOW-ONLY
Info: the last full review covered f9895d66; the scoped check covered 75bfb16d; every later commit up to the reviewed one holds the id fixture polish (077b4f62), the review note, merge of 1.20.1, gate-text batch E and the time log, none of which changes a tool
Info: earlier rounds: round 1 (5e944c74) fixed in f764aba8, 74ba8892 and 9028d5c5; round 2 (9028d5c5) fixed in 0fa9aa41 and dfdcb33c; round 3 (dfdcb33c) triggered the stop rule; the owner chose "Redesign: compare meaning" (R5-18) and the redesign is f9895d66
Info: rulings applied: R5-5, R5-7, R5-8, R5-11, R5-12, R5-13, R5-14, R5-15, R5-18
Info: no test or gate was weakened; the ledger text is the coordinator's batch C (2753bdbc)
Info: the switch-off sweeps ran on temp copies; every declared rewrite and normaliser rule turns generated.mjs --control into CONTROL FAILED when disabled, and selftest --extra counts 40 controls
Info: normalise() treats {forge:conditional, conditions:X, recipes:[{conditions:A, recipe:{conditions:B}}]} as plain {conditions:B}; crafted input only, no such file in the data
Info: parseSnbt reads 007 as 7 where Minecraft reads a string; crafted input only
Info: the generic neoforge: to forge: rewrite cannot reach a wrong id at the pinned upstream (only forge:intersection and forge:mod_loaded occur)

Findings:
- F1 (Low) [found f9895d66]: ids-1.20.1.json dropped four real items (music_disc_5, music_disc_11, music_disc_13, disc_fragment_5) and kept model names that are not items | FIXED 75bfb16d
- F2 (Low) [found f9895d66]: no control refused a reordered shaped pattern, an SNBT type suffix or a two-branch forge:conditional wrapper | FIXED 75bfb16d
- F3 (Low) [found f9895d66]: RESUME.md and the proposed gate wording were stale | FIXED 75bfb16d
- F4 (Low) [found 75bfb16d]: the lang-derived id set missed 33 real ids (smithing templates, wall banners) and admitted about 31 text-only keys | FIXED 077b4f62

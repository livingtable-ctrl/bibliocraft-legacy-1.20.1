Reviewed commit: 9b1cd3a4
Reviewer: Opus advisor (scoped check of the polish diff a4737cb5 after a fresh review of 672df744), results confirmed by Coordinator 6
Verdict: LOW-ONLY
Info: the last full review covered 672df744 and triggered the R23 stop rule on tools/port-helper/compare/ids.mjs; the owner chose Runtime check (Recommended), ruling R6-5: the static scan states its scope (ids.mjs header, T6 G6 and T8 G5 text, batch M6) and a T17 runtime registry gate is owed; the finding itself is kept in full in port/notes/T8/REVIEW-ROUND6.md
Info: earlier rounds: 2d14e1f8 (fixed in 820dcae7 and 2471da7c), 820dcae7 reviewed twice (fixed in e7822c0d, 09731e9c; raw result of one in port/notes/T8/REVIEW-ROUND2.md), 2c2ec3d1 (fixed in 180928eb), ee6b7286 (fixed in c32db0a8 and 672df744)
Info: rulings applied: R5-28 to R5-43 and R6-1 to R6-7, listed in port/notes/T8/RESUME.md; the ordering proof for loot conditions (port/notes/T8/LOOT-CONDITIONS.md) held in every round
Info: no test or gate was weakened; gate-text batches M to M6 and P were carried from the coordinator (PORT DOCS OK 26)

Findings:
- F1 (Low) [found 672df744]: the undyed pedestal colour line sat in appendHoverText, so the ADDITIONAL hide flag hid it and it printed before the enchantment lines, unlike vanilla and 1.21.1 | FIXED 3089d6ca
- F2 (Low) [found 672df744]: LootTableConditions javadoc and LOOT-CONDITIONS.md called LootDataManager the first listener, but it is the second of the five vanilla ones | FIXED 3089d6ca
- F3 (Low) [found 672df744]: CONTRACTS.md held two contradictory parentheticals about a throwing reload listener | FIXED 3089d6ca
- F4 (Low) [found 672df744]: colorText documented a plain RGB parameter and DESIGN.md D9 omitted argb after R6-3 | FIXED 3089d6ca
- F5 (Low) [found a4737cb5]: the tooltip listener ran at normal priority, so another mod's line could shift the insert position | FIXED 9b1cd3a4
- F6 (Low) [found a4737cb5]: the javadoc claimed lore and the advanced extras are the only lines after the colour line, which is false for stacks edited by command | FIXED 9b1cd3a4
- F7 (Low) [found a4737cb5]: an empty tooltip list made the insert index out of bounds | FIXED 9b1cd3a4
- F8 (Low) [found a4737cb5]: the CONTRACTS.md edit left a parenthetical that contradicted its sentence | FIXED 9b1cd3a4
- F9 (Low) [found a4737cb5]: RESUME.md was one round behind | FIXED 9b1cd3a4

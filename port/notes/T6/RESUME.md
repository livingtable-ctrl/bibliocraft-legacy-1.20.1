# T6 resume (context use: not measured)
State at commit 0fa9aa41 on port/T6 (batch C and 1.20.1 63d1ce0f merged). Ledger G0-G6 met at 5e944c74; G7 (review) open.
Review rounds: round 1 (5e944c74) 4 High 3 Medium 7 Low, fixed in f764aba8, 74ba8892 (R5-11), 9028d5c5 (R5-12), 0fa9aa41 (round 2 Medium/Low fixes). Round 2 (9028d5c5): 1 High open, 2 Medium + 2 Low fixed in 0fa9aa41.
OPEN HIGH (round 2 finding 1), asked the coordinator: expectedTree keeps 1.21-only ids: potion_shelf_potions tag lists minecraft:ominous_bottle as required; 11 fancy_crafter recipes use minecraft:crafter. Plan: --compare refuses refs to items missing on 1.20.1 (existence from the 1.20.1 client jar models, as R5-5) unless a declared substitution; control with an ominous_bottle entry. Wait for the coordinator's ruling (R7 if the crafter recipe choice is gameplay).
Stop rule: generated.mjs has Medium+ in rounds 1 and 2; a third Medium+ round stops the task and goes to the coordinator.
Next: apply the ruling, re-run `node tools/port-helper/compare/selftest.mjs --extra` and --control (11/11), fresh full review (round 3), write port/notes/T6/review.md (closed format), commit, G7, re-run ledger + redact + scan-paths, send the coordinator the final-commit approval request, then merge turn only on a quoted owner yes. Batch D proposals: port/notes/T6/proposed-gate-changes.md (T16 G4 text, new T6 G8 = selftest --extra 25/25).
Mutation tests must run on temp copies, never in the worktree under review.

## Update after round 3 (commit dfdcb33c)
STOPPED by the R23 stop rule: round 3 found a Medium in generated.mjs (recipe advancement requirements order: 1.20.1 datagen writes has_the_recipe LAST, upstream first; also Forge 47 conditional wrapper vs flat `conditions`). Reported to the coordinator with options (a) symmetric normalisation (recommended), (b) declare upstream order as the required port form, (c) redesign to normalise both sides. Do not change generated.mjs until the coordinator rules.
Lows still open: ids-1.20.1.json counts pseudo item models (about 184) and mixes items/blocks; coverageFailedCase does not test the guard in main(); mutation sweep was incomplete (8 of 40 done, all killed). Mutation tests only from a clone under os.tmpdir(), never with GIT_DIR set.
Reviewer incident (repaired, verified): a stray commit 173a23ea may remain unreferenced in the object store.

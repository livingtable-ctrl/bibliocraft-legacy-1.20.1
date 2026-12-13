# T6 resume (context use: not measured)
State: branch port/T6, batch C and 1.20.1 63d1ce0f merged. Ledger G0-G6 met; G7 (review) open until review.md is committed.
History: round 1 (5e944c74) 4 High; round 2 (9028d5c5) 1 High; round 3 (dfdcb33c) Medium, stop rule; owner decided "Redesign: compare meaning" (R5-18); final review of f9895d66 LOW-ONLY, Lows fixed in the polish commit, then a scoped check.
Rulings applied: R5-5, R5-7, R5-8, R5-11 to R5-15, R5-18.
Next: scoped check of the polish commit, write port/notes/T6/review.md (closed format), commit, run G7 and the full ledger, redact, path scan; send the coordinator the final-commit approval request and the final wording (port/notes/T6/proposed-gate-changes.md FINAL section: extra-controls gate 40/40, T16 G4). Merge and push only on the coordinator quoting the owner's yes.
Mutation tests only from a clone under the system temp folder, never with GIT_DIR set, and never print a temp path.

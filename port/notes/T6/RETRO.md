# T6 retro (new lessons only)

- A control built from the tool's own expected tree cannot see a rule missing on both sides; keep hand-written golden files with accepted and refused forms next to any rewrite.
- Compare meaning, not form: put both sides through one normaliser (defaults, ordering, wrapper forms) and keep declared rewrites only for real semantic changes. Rewriting only the expected side cost three review rounds.
- Count every control in the summary line and pin the count in a gate; an uncounted extra line turns nothing red.
- Switch every rule off once on a temp copy before claiming a control is not vacuous; two of the first claims were wrong.
- Mutation tests must run in a clone under the temp folder; a harness that sets GIT_DIR can write into the real repo.
- Ids that must exist on the target version come from the target's own jar (lang keys, blockstates, item models for templates), never from a guess; check both directions (real ids refused, text-only keys admitted).
- Datagen output shape (what 1.20.1 writes) differs from the 1.21 files in ways a rewrite list misses: requirement order, defaults, conditional wrappers; read the loader and builder sources early.

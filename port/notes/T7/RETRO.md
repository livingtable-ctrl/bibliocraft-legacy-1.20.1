# T7 retro (new lessons only)

- A ledger whose CHECK names a flag must be run once against the real tool before dispatch: G1, G3 and G4 called `--verify` and `--audit`, which rewrite.mjs never had, and G2 pointed at a folder with no data/ files.
- A "changed lines are all explained" audit must compare the whole file with the rule engine's output, not test line membership: a subset test lets a deleted rewritten line pass (review F1).
- Gate commands that run a tolerated-errors Gradle build need quiet output: the ledger checker cuts a command's output at 1 MiB and a baseline tree prints 2583 javac errors (run-gradle --quiet).
- A log trust check must read the log itself (BUILD FAILED), not only the exit code: run-gradle --allow-fail exits 0 for any Gradle exit, and javac output is not always grouped under its own task header.
- On Windows git checkouts the working tree holds CRLF while the committed blob is LF: compare against the engine output after normalising line endings, and let `git hash-object` decide equality of unchanged files.
- Never pass `/dev/null` as a path argument to a Node script from Git Bash: it creates a file named `nul` in the working directory.
- A rewrite run takes seconds but the timelog format floors every line at 1 minute, so three rule lines on one run overstate the helper's time; the header discloses it.
- Datapack JSON lives in forge/src/main/generated (datagen output), not in the hand-made resources: a sweep over `src/main/resources` has no data/ files to rewrite, and T16 regenerates the rest.
- check-review counts a fix as owned only outside the task's own folder, notes, time log and ledger: a task whose tooling lives in its task folder (audit.mjs) cannot show FIXED lines; keep tools out of task folders or get a ruling up front (R5-25).
- Scripts that judge a tree should read committed blobs (ls-tree, hash-object --no-filters), not the working tree: Windows checkouts convert line endings and the results then depend on the machine.

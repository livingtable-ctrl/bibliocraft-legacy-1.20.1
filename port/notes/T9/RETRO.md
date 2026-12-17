# T9 retro (new lessons only)

- A control that catches its mutant only through a side effect (an unawaited close) proves nothing: check each marked condition by deleting it and reading which control case fails, and make the failing case name the condition.
- A test that waits on a timer to order events can only fail falsely; poll the observable state (the log file) with a cap instead.
- A flush-at-close line needs its own planted case ending in an unterminated line, and its own marked condition in the sweep.
- Lint rules that match 1.21 names fire even on lines carrying an API-DIFF mark: rename the method (getItemCapability to getItemHandler) instead of arguing with the lint.
- Merging the plan's ledger copies over a closed ledger resets its evidence: on a conflict take the closed ledger and change only the gate block that the batch changed.
- A gate-check run of one gate needs the ledger prefix (--only GATES:G10) and --cwd . for tools called by repo-relative path.
- Time-log minutes can be taken from commit timestamps when no clock was read; say so in the log header.

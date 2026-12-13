# T5 retro (new lessons only)

- A checker that treats "other lines" as free text drops real data silently: refuse anything that looks like a record but does not parse, and any stray file in the folder.
- When a gate text fixes the control count (CONTROL OK 3/3), fold new planted faults into the existing cases instead of adding cases; each sub-fault still needs its own mutation test (remove the guard, expect FAILED 2/3).
- A "--plant" self-test must first prove the file is clean, then change exactly one line and require exactly one difference; otherwise a stale file counts as "caught".
- Two scripts that import each other deadlock under a top-level await: pass the shared functions in as arguments.
- Generated files owned by the task (port/TIMELOG.md) change with every log edit: commit the regenerated file before naming the reviewed commit.
- Take times from `date` at each log line; a later correction to a guessed figure costs a commit.
- gate-check needs --reverify (not the default run) to refresh evidence of a met gate after the code changed.

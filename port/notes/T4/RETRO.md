# T4 retro (new lessons only)

- A check that reads a map or tree must refuse an empty or data-less input (exit 2); "scanned N files" in the output makes a vacuous pass visible.
- Put every rewrite rule in the control with the exact output string; a conversion precondition that only asserts "now passes" lets a wrong prefix length through.
- Check the target loader's real source (sources jar) before a mechanical rename: Forge 47 reads `conditions`, not `forge:conditions`, in recipes and advancements.
- Run gate-check --reverify and redact BEFORE every commit of a ledger: a re-run after the commit leaves a local path in the working tree and stale hashes in the commit.
- gate-check needs `--approve` once per changed script before it runs the checks (without it nothing runs and no PASS line prints).
- T1's lib.mjs git() with buffer plus input fails on Node 24; use execFileSync directly.

# Proposed gate changes r5 (T1, R23 polish of review F1 and F4)

Written against the CURRENT plan/tools/make-ledgers.mjs (sha256 89693a311fc1). Edits: 4. Rulings: R13-l (F1, Medium: a required step that a shell trick makes non-failing), F4 (Low). Tested in a temp root with the upstream clone: all edits apply once, IN SYNC 22, make-ledgers 4/4, SHAS 26, lint 22/22, controls 22/22, gate-lint OK, stage A MATCHED G0-G11 and G13. Only the T1 ledger text changes (G11's line-break list names U+001C-U+001E; G15 has the new rules and counts).

## What check-ci now also refuses (every required step: build, GameTests, result check, silent-override, residue, path scan)
| Condition (marked) | Planted shapes (each with its own message) |
|---|---|
| or-fallback | `|| true`, `|| echo skipped`, `|| :` on each of the six steps |
| exit0 | `; exit 0` and `&& exit 0` at the end of a line on each of the six steps; a lone `exit 0` line; `exit 0  # until T18`, `exit 0;`, a lone `exit`, `run: exit 0; ./gradlew ...` |
| set-e | `set +e`, `set +ex` and `set +o errexit` in the Build step (`set -euo pipefail` and `set +x` pass) |
| pipefail-all | `./gradlew :forge:build | tee` and `scan-paths.mjs --history | cat` with no pipefail |
31 marked conditions (27 + 4), 121 planted workflows (79 + 42), 31 markers (the second round added no marker: exit0 now also refuses `exit 0  # until T18`, `exit 0;` and a lone `exit`; set-e also refuses `set +ex` and `set +o errexit`; the result-check step is planted too; `set -euo pipefail` and `set +x` are planted as passing).

## Notes
- Fixed in code in the same pass (no gate text): F2 (the run-gradle control's call-site run passes --peak-mb 1, so it no longer depends on the machine's free RAM), F3 (the leftover-sample message now says "restore it with git restore if it is tracked, else delete it"), F5 (RESUME.md refreshed).
- G22's text does not list the line-break characters (only G11's does), so F4 is one edit.
- Accepted by design (added to the list at the top of check-ci.mjs): a fallback that needs deliberate crafting (`||` split across a line continuation, `exit 0` hidden in an alias or a sourced script).

- A `${{ vars.X || '-Xmx3g' }}` expression in a required step's env passes (planted). Also on the Info list: `if ! ./gradlew ...; then` around a step command, Gradle `--dry-run` or `-m`.

## Edits

### 1. G15 CHECK and EXPECT: 31 markers (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
mutation-sweep.mjs tools/infra/check-ci.mjs --expect 27', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 27\\/27 mutants caught/'
````
After:
````text
mutation-sweep.mjs tools/infra/check-ci.mjs --expect 31', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 31\\/31 mutants caught/'
````

### 2. G15 text: required-step shell rules, 31 / 121 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
the check has 27 marked conditions, each caught by the mutation sweep, and the control plants 79 workflow faults
````
After:
````text
every required step (the build, the GameTests, the result check and the three Node-check steps) is refused if it has || anywhere in its command lines, ends in exit 0 (with or without a semicolon or a trailing comment) or a lone exit line, or turns errexit off with set +e, set +ex or set +o errexit, and a pipe in any of them needs pipefail like the GameTest step; the check has 31 marked conditions, each caught by the mutation sweep, and the control plants 121 workflow faults
````

### 3. G15 text: planted shell tricks (incl. the trailing-comment and set +ex shapes) (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
a push trigger with a filter, a value or nested under another trigger
````
After:
````text
a push trigger with a filter, a value or nested under another trigger, `|| true`, `|| echo skipped`, `|| :`, `; exit 0` and `&& exit 0` on each required step, a lone exit 0 line, `exit 0  # until T18`, `exit 0;`, `run: exit 0; ./gradlew ...`, a lone exit, set +e, set +ex and set +o errexit (while set -euo pipefail, set +x and a ${{ a || b }} expression pass), and a pipe without pipefail on the build and path-scan steps
````

### 4. G11 text (F4): U+001C-U+001E are line breaks (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
U+2028, U+2029, U+0085, VT and FF turned into line breaks
````
After:
````text
U+2028, U+2029, U+0085, VT, FF and U+001C-U+001E turned into line breaks
````

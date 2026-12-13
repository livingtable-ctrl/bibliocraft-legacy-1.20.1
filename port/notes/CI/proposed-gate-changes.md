# Proposed gate changes (CI scope, for the coordinator; R18)
All text to find occurs once in `ports/bibliocraft/plan/tools/make-ledgers.mjs` (T1's ledger). Numbers measured in the CI-scope worktree at the commit named in review.md. The sweep counts and EXPECT lines change; every control that must still fail is listed.

### 1. T1 G12 (owned-errors): one more planted case, EXPECT 3/3 becomes 4/4
Before (end of the gate text):
````text
and a non-numeric --max exits 2 before any count is printed (run through the command line on canned logs)
````
After:
````text
a javac count of 1000 or more is read with its thousands separator (`1,001 errors` is 1001, found on the real tree as `1,680 errors`): an owned error among 1001 parsed errors is reported instead of the log being refused as UNKNOWN, and a non-numeric --max exits 2 before any count is printed (run through the command line on canned logs)
````
Before: `e: 'CONTROL OK owned-errors 3/3'`
After: `e: 'CONTROL OK owned-errors 4/4'`
Control that must still fail: with the old regex `^(\d+) errors?\s*$` restored, `node tools/owned-errors.mjs --control` prints `CONTROL FAILED owned-errors 3/4` (measured).

### 2. T1 G15 (check-ci): edits to the gate text, then the CHECK/EXPECT
Edit a. Before: `checks its result afterwards under if: always(), and has steps that mention the silent-override lint, the residue scan and the path scan, in every job and every matching step`
After: `checks its result afterwards under if: always() && steps.scope.outputs.full == 'true', and has steps that mention the silent-override lint, the residue scan (bare scripts, or node tools/infra/ci-scope.mjs lint silent-override|residue) and the path scan, in every job and every matching step`
Edit b. Before: `(an allow-list: no if: except exactly always(), continue-on-error absent or false, at job and step level)`
After: `(an allow-list: no if: except exactly always() on the Node-check steps, exactly steps.scope.outputs.full == 'true' on the strict build and the GameTests, exactly always() && steps.scope.outputs.full == 'true' on the result check and exactly steps.scope.outputs.full != 'true' on the scoped compile step, continue-on-error absent or false, at job and step level; each of those four steps must carry its exact if:; a job with one of them needs exactly one plain step with id: scope running node tools/infra/ci-scope.mjs status, before them all, and a scoped compile step beside every strict build)`
Edit c. Before: `every required step (the build, the GameTests, the result check and the three Node-check steps)`
After: `every required step (the build, the GameTests, the result check, the three Node-check steps and the ci-scope status, lint and compile steps)`
Edit d. Before: `a workflow that sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED anywhere (workflow, job or step env) is refused, and the check also reads forge/build.gradle and refuses it unless it holds the guard that throws when GITHUB_ACTIONS is true and that variable is set (the text of the guard is checked, the build is not run)`
After: `a workflow that sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED or BIBLIOCRAFT_CI_SCOPED_COMPILE anywhere (workflow, job or step env) is refused, and the check also reads forge/build.gradle and refuses it unless it holds the guard (the text of the guard is checked; the guard itself was run on the real build, ruling R13-n narrowed): on GitHub Actions the first variable throws unless the second is set and the command line names exactly the four compile tasks (compileApiJava, compileJava, compileDataJava, compileTestJava), and the second alone throws; planted: guard removed, throw changed to println, GITHUB_ACTIONS replaced by false, marker unread, task list widened with :forge:build or shortened, task-name comparison deleted, marker-alone throw removed or turned into println`
Edit e. Before: `the check has 33 marked conditions, each caught by the mutation sweep, and the control plants 124 workflow faults`
After: `the check has 45 marked conditions, each caught by the mutation sweep, and the control plants 164 workflow faults`
Edit f. Add to the list of planted faults (after "or if: false"): `, the scope step missing, duplicated, not running ci-scope.mjs status, switched off, or placed after a step that reads it, in a second job without one, the strict build or the GameTests with no if:, with != 'true', == 'false', a ${{ }} wrapper, a misspelled steps.scope output, always() or always() && false or || true, the result check with only always(), the scoped compile missing, switched off or with the wrong if:, a job with a strict build but no scoped compile, the lint steps replaced by echo, and BIBLIOCRAFT_CI_SCOPED_COMPILE in a workflow, job or step env`
CHECK before: `node tools/infra/check-ci.mjs && node tools/infra/check-ci.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-ci.mjs --expect 33`
CHECK after: same with `--expect 45`
EXPECT before: `/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 33\\/33 mutants caught/`
EXPECT after: `/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 45\\/45 mutants caught/`

### 3. New T1 gate (suggested id G23): ci-scope and the git() helper
Text: `CI judges only the files of merged porting tasks (T8-T17, merged = port/notes/T<n>/review.md exists or was ever added in HEAD's history) and becomes strict when T8-T18 have all merged: tools/infra/ci-scope.mjs prints what each step judged ("0 of 10 porting tasks merged: nothing judged" when none), runs each lint once per merged task with --owns-from, judges the javac errors of the four compile tasks per merged task through owned-errors (a compile task that is absent, NO-SOURCE, SKIPPED or FROM-CACHE, a non-zero Gradle exit, or an untrusted log fails; with no task merged the log must still be trustworthy), refuses to run the scoped compile once every task has merged, fails status on GitHub Actions without a writable GITHUB_OUTPUT, and fails on a ledger that resolves to two folders; planted: 17 cases, and the mutation sweep removes each of the 8 marked conditions and every mutant must make the control fail; the git() helper returns a Buffer for { buffer: true } with a string input (the Node 24 ERR_UNKNOWN_ENCODING shape) and a string in text mode (4 cases)`
CHECK: `node tools/infra/ci-scope.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/ci-scope.mjs --expect 8 && node tools/infra/lib.mjs --control`
EXPECT: `/CONTROL OK ci-scope 17\\/17[\\s\\S]*MUTATION SWEEP OK 8\\/8 mutants caught[\\s\\S]*CONTROL OK lib-git 4\\/4/`
Plus the port-docs ledger sha list (`port/LEDGER-SHAS.txt`) follows from the ledger edit (yours).

### 4. Info finding (not a CI-scope edit): the compile gates of T14, T15, T16 (and T8-T13 use the same `c:` line, make-ledgers.mjs line 23)
`node tools/run-gradle.mjs --task T<n> --allow-fail :forge:compileJava` compiles only the main source set. The data and test source sets are compiled by `:forge:compileDataJava` and `:forge:compileTestJava` (measured: 1256 and 55 errors on the unported tree), so errors in T16's `forge/src/data/**` and T17's `forge/src/test/**` could never count. Fix in the same batch: add the other three compile tasks to that command (`:forge:compileApiJava :forge:compileJava :forge:compileDataJava :forge:compileTestJava`), and then the log holds all four. Note `tools/run-gradle.mjs` names the log after the first task, so the owned-errors `--task T<n>` log name changes with the first task given; keep `:forge:compileJava` first or pass `--log`.

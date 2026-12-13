# Proposed gate changes (CI scope, for the coordinator; R18)
Every "before" is make-ledgers.mjs source text (escaped strings) and occurs once in the order applied. Numbers measured in the CI-scope worktree (see review.md for the commit). Controls that must still fail: owned-errors with its old regex restored prints `CONTROL FAILED owned-errors 3/4`; each of the 49 check-ci and 10 ci-scope marked conditions is caught by its mutation sweep; lib.mjs `--control` with the old git() body prints 3/4 on Node 24, and the Node-independent exec-options case fails on any version.

### 1. T1 G12 owned-errors: one more planted case, EXPECT 3/3 becomes 4/4 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
and a non-numeric --max exits 2 before any count is printed (run through the command line on canned logs)', c: 'node tools/owned-errors.mjs --control', e: 'CONTROL OK owned-errors 3/3' },
````

````text
a javac count of 1000 or more is read with its thousands separator (`1,001 errors` is 1001, found on the real tree as `1,680 errors`): an owned error among 1001 parsed errors is reported instead of the log being refused as UNKNOWN, and a non-numeric --max exits 2 before any count is printed (run through the command line on canned logs)', c: 'node tools/owned-errors.mjs --control', e: 'CONTROL OK owned-errors 4/4' },
````

### 2. T1 G15 check-ci text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
checks its result afterwards under if: always(), and has steps that mention the silent-override lint, the residue scan and the path scan, in every job and every matching step
````

````text
checks its result afterwards under if: always() && steps.scope.outputs.full == \'true\', and has steps that mention the silent-override lint, the residue scan (bare scripts, or node tools/infra/ci-scope.mjs lint silent-override|residue) and the path scan, in every job and every matching step
````

### 3. T1 G15 check-ci text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
(an allow-list: no if: except exactly always(), continue-on-error absent or false, at job and step level)
````

````text
(an allow-list: no if: except exactly always() on the Node-check steps, exactly steps.scope.outputs.full == \'true\' on the strict build and the GameTests, exactly always() && steps.scope.outputs.full == \'true\' on the result check and exactly steps.scope.outputs.full != \'true\' on the scoped compile step, continue-on-error absent or false, at job and step level; each of those four steps must carry its exact if:; a job with one of them needs exactly one plain step with id: scope running node tools/infra/ci-scope.mjs status, before them all, and a scoped compile step beside every strict build)
````

### 4. T1 G15 check-ci text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
every required step (the build, the GameTests, the result check and the three Node-check steps)
````

````text
every required step (the build, the GameTests, the result check, the three Node-check steps and the ci-scope status, lint and compile steps)
````

### 5. T1 G15 check-ci text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
a workflow that sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED anywhere (workflow, job or step env) is refused, and the check also reads forge/build.gradle and refuses it unless it holds the guard that throws when GITHUB_ACTIONS is true and that variable is set (the text of the guard is checked, the build is not run)
````

````text
a workflow that sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED or BIBLIOCRAFT_CI_SCOPED_COMPILE anywhere (workflow, job or step env) is refused, and the check also reads forge/build.gradle and refuses it unless it holds the guard (the text of the guard is checked; the guard itself was run on the real build, and narrows ruling R13-n): on GitHub Actions the first variable throws unless the second is set and the command line names exactly the four compile tasks (compileApiJava, compileJava, compileDataJava, compileTestJava), and the second alone throws; planted: guard removed, throw changed to println, GITHUB_ACTIONS replaced by false, marker unread, task list widened with :forge:build or shortened, task-name comparison deleted, marker-alone throw removed or turned into println
````

### 6. T1 G15 check-ci text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
the check has 33 marked conditions, each caught by the mutation sweep, and the control plants 124 workflow faults
````

````text
the check has 49 marked conditions, each caught by the mutation sweep, and the control plants 190 workflow faults
````

### 7. T1 G15 check-ci text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
a job or required step switched off or allowed to fail (job-level if: false or continue-on-error, a quoted true, a negated true, always() && false, if: false)
````

````text
a job or required step switched off or allowed to fail (job-level if: false or continue-on-error, a quoted true, a negated true, always() && false, if: false), the scope step missing, duplicated, not running ci-scope.mjs status, switched off, or placed after a step that reads it, or in a second job without one, the strict build or the GameTests with no if:, with != \'true\', == \'false\', a ${{ }} wrapper, a misspelled steps.scope output, always() or always() && false or || true, the result check with only always(), the scoped compile missing, switched off or with the wrong if:, a job with a strict build but no scoped compile, the lint steps replaced by echo, BIBLIOCRAFT_CI_SCOPED_COMPILE in a workflow, job or step env, one step that both runs the build and a Node check or the scoped compile (the separate steps removed), a ci-scope lint or compile step with --root or --control, and a build.gradle without the outputs.upToDateWhen { false } line inside the tolerated-errors block, a lint or path scan or compile step whose NAME mentions the build or the GameTests (refused when it takes the strict if:, accepted with its own if:), a lint or status step with an extra command line, a checkout without fetch-depth: 0
````

### 8. T1 G15 check-ci: CHECK and EXPECT (sweep 33 becomes 49) (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
c: 'node tools/infra/check-ci.mjs && node tools/infra/check-ci.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-ci.mjs --expect 33', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 33\\/33 mutants caught/' },
````

````text
c: 'node tools/infra/check-ci.mjs && node tools/infra/check-ci.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-ci.mjs --expect 49', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 49\\/49 mutants caught/' },
````

### 9. T1 new last gate: ci-scope and the git() helper (appended after the last T1 gate, so no id shifts) (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)

````text
the zip reader reads it', c: 'node tools/infra/check-jar.mjs --control', e: 'CONTROL OK check-jar 17/17' },
  ] });
````

````text
the zip reader reads it', c: 'node tools/infra/check-jar.mjs --control', e: 'CONTROL OK check-jar 17/17' },
    { t: 'CI judges only the files of merged porting tasks (T8-T17, merged = port/notes/T<n>/review.md exists or was ever added in HEAD\'s history) and becomes strict when T8-T18 have all merged: tools/infra/ci-scope.mjs prints what each step judged ("0 of 10 porting tasks merged: nothing judged" when none), runs each lint once per merged task with --owns-from, judges the javac errors of the four compile tasks per merged task through owned-errors (a compile task that is absent, NO-SOURCE, SKIPPED or FROM-CACHE, a non-zero Gradle exit, or an untrusted log fails; with no task merged the log must still be trustworthy), refuses to run the scoped compile once every task has merged, runs the bare whole-tree lints once every task has merged (a file no task owns is linted too), fails status on GitHub Actions without a writable GITHUB_OUTPUT, and fails on a ledger that resolves to two folders, and refuses a shallow clone; planted: 19 cases, and the mutation sweep removes each of the 10 marked conditions and every mutant must make the control fail; the git() helper returns a Buffer for { buffer: true } with a string input (the Node 24 ERR_UNKNOWN_ENCODING shape) and a string in text mode (5 cases, one independent of the Node version)', c: 'node tools/infra/ci-scope.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/ci-scope.mjs --expect 10 && node tools/infra/lib.mjs --control', e: '/CONTROL OK ci-scope 19\\/19[\\s\\S]*MUTATION SWEEP OK 10\\/10 mutants caught[\\s\\S]*CONTROL OK lib-git 5\\/5/' },
  ] });
````

## Note for batch F (not an edit here)
`make-ledgers.mjs` line 23 (the compile gate command `c:` shared by the porting tasks) runs only `:forge:compileJava`. The data and test source sets are compiled by `:forge:compileDataJava` and `:forge:compileTestJava` (measured on the unported tree: 1256 and 55 errors), so errors in `forge/src/data/**` and `forge/src/test/**` can never count there. Add the other three compile tasks to that command; `tools/run-gradle.mjs` names the log after the first task, so keep `:forge:compileJava` first (or pass `--log`).
Plus: `port/LEDGER-SHAS.txt` follows from the ledger edit (yours).

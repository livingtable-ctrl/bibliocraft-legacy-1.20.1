# CI scope: what was built and what was measured (brief BIBLIOCRAFT-CI-SCOPE, owner decision 2026-12-13 "Scan ported files only")

## Design
- `tools/infra/ci-scope.mjs` (new): `status`, `lint <silent-override|residue>`, `compile`, `--control` (19 cases, 10 marked conditions, sweep 10/10).
- Judged list: T8-T17 (their OWNS globs split forge/src exactly: 236 Java files, none unowned, none doubly owned). NOT judged by design: T7 (OWNS `forge/src/**`, a whole-tree sweep: merging it would judge everything) and T22 (OWNS `forge/src/main/java/**`, covered by the owners; its tests sit under T17).
- Merged = `port/notes/T<n>/review.md` exists, or HEAD's history ever added it (a later delete or move does not un-merge; planted case). Ruling R5-20 (option A): CI is strict (strict `./gradlew :forge:build` and the GameTests required, no code change) once T8-T18 have all merged, so the strict build is proven on T18's own branch.
- Workflow: step `id: scope` (`ci-scope.mjs status`, writes `full=true|false` to `$GITHUB_OUTPUT`); lints through `ci-scope.mjs lint`; `Scoped compile` runs when `full != 'true'`; Build, GameTests run when `full == 'true'`; the result check runs `always() && full == 'true'`. The scoped compile itself refuses (exit 1) when every task has merged, so a missing or misread output turns red, never a silent skip of the strict build.
- Scoped compile: `gradlew --no-daemon :forge:compileApiJava :forge:compileJava :forge:compileDataJava :forge:compileTestJava` with BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED=1 and BIBLIOCRAFT_CI_SCOPED_COMPILE=1 in the Gradle child only; output goes to `build/logs/compileJava.raw.log` (one file, Gradle's own order, no shell pipe); `owned-errors.mjs` runs per merged task; with 0 merged it runs once with a glob that can never match, labelled "log trust check only". Non-zero Gradle exit, a missing/NO-SOURCE/SKIPPED/FROM-CACHE compile task, exit 3 (UNKNOWN) all fail.
- `forge/build.gradle` guard: on GitHub Actions BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED throws unless the marker is set AND the command line is exactly the four compile tasks; the marker alone throws. This narrows T1 ruling R13-n; the list of what newly passes is in the check-ci header.

## Measured on the real tree (Gradle under the claim, 2026-12-13)
- 0 merged: scoped compile OK (also with GITHUB_ACTIONS=true): "OWNED ERRORS 0 (foreign errors ignored: 3070)"; api 79, main 1680, data 1256, test 55 errors.
- Four negative runs under GITHUB_ACTIONS=true fail at configuration with the guard message: both envs with `:forge:build`; the compile env alone; both envs with 3 of the 4 tasks; the marker alone (without GITHUB_ACTIONS) also throws.
- Defect found and fixed at its source: javac prints a count of 1000 or more with a thousands separator (`1,680 errors`); `tools/owned-errors.mjs` read only plain digits, so every real log was refused as UNKNOWN. owned-errors now reads both; its `--control` goes 3/3 to 4/4 and the old parser fails the new case (3/4).
- With the tolerated-errors env Gradle prints `UP-TO-DATE` for the four compile tasks although they ran (their diagnostics and `N errors` line come right before the label; compileDataJava and compileTestJava have no plain `> Task` line at all). `forge/build.gradle` forces upToDateWhen false there, so UP-TO-DATE is accepted and absent / NO-SOURCE / SKIPPED / FROM-CACHE are refused.
- Windows: a repository path with a space broke `shell: true` spawning; the gradlew path is now quoted. CI (Linux) is unaffected.
- `tools/infra/lib.mjs` git(): Node 24 throws ERR_UNKNOWN_ENCODING only for `{ buffer: true }` with a STRING input (`encoding: 'buffer'` is used to encode the input). Buffer mode now passes no encoding and converts a string input to a Buffer. Control `node tools/infra/lib.mjs --control` 4/4; with the old body it fails (3/4).

## Review round 1 (Opus, 8a3964a4): 1 High, 1 Medium, 5 Low, 2 Info, all fixed in the next commit
- High: a step that ran the build and also a Node check took the strict if: and skipped the check until T18: now `cond:one-role` (a step plays one role) and `cond:scope-exact` (the lint and compile steps are exactly their one command), both planted.
- Medium: once every task has merged the lints judged only the OWNS globs: `ci-scope.mjs lint` now runs the bare whole-tree lint when strict (`cond:lint-full`, planted with a file no task owns).
- Low: the guard task list is parsed element by element (a double-quoted extra task is refused); `outputs.upToDateWhen { false }` is pinned by `cond:guard-uptodate`; a git failure in the merged signal is an error, not "not merged"; the lib git() control got a Node-independent case (exec options, 5/5); stale header wording fixed.

## Review round 2 (Opus, e72d59bb): 1 High, 1 Medium, 2 Low, 1 Info, all fixed in the next commit
- High: a step's role was read from its `name:` line too (a lint named "... :forge:build" could take the strict if: and be skipped until T18; B kept always() and was refused): roles now come from the step's `run:` lines only (`runLines`), planted A (lint), C (path scan), D (scoped compile) refused and B accepted; the scope, lint and compile steps must be exactly their one command.
- Medium: a shallow clone silently un-merged a task whose review.md had moved: `isMerged` throws on a shallow repository (`cond:shallow`, planted with a depth-1 clone) and check-ci requires `fetch-depth: 0` on the checkout (`cond:fetch-depth`).
- Low: `outputs.upToDateWhen { false }` is pinned inside the `if (compileErrorsExpected)` block; the shell tricks are planted again on the bare lint scripts. Info: the env of the ci-scope steps is on the accepted-by-design list.
- The plants that put a second `run:` key into the Build step (invalid YAML) were rewritten as one run block.

## Review round 3 (Opus, cffd05a9): LOW-ONLY, no Critical, High or Medium; 4 Low, 2 Info, all Lows fixed in the polish commit
- Low 1: runLines took the first `run:` at any indent, so an env: or with: entry named `run` became the step command (a Build with `|| true` below it passed). Now only the run: key at the step own indent is read; planted under cond:or-fallback (no new marker, sweep stays 49).
- Low 2: the check-ci header list of what now passes missed the round-2 widening (a step with role words only in name/env/with is no longer a required step): added as item 4.
- Low 3: the merged signal missed a note dropped by a merge resolution (git default history simplification follows only the parent without the note): `--full-history`, planted as a merge-drop case inside the existing history case (still 19 cases).
- Low 4: this file said 18 cases / 9 conditions: now 19 / 10.
- Info: bare lints with arguments, scan-paths without --history, multi-line pwsh Build, sparse-checkout, timeout-minutes 0 (all as accepted by the 28d0c620 checker); `./gradlew ... && echo built` added to the check-ci header list.

## Ruling R5-21 (coordinator): T1 is closed
T1 keeps the evidence its review gate (G23) earned at f9dc8a2 and is not re-run. A later change to a file T1 owned is judged by the review gate of the task that makes it: this note's review.md covers every T1-owned file changed here (check-ci.mjs, lib.mjs, owned-errors.mjs, build.yml, build.gradle; also the new ci-scope.mjs). Only the T1 gates whose definitions changed (G12, G15, G21) were re-run, never the whole ledger with --reverify; G23 was not forced to re-run and its old evidence line is untouched.

## Accepted by design (Info, R23)
- A wrongly committed review.md turns CI judged/strict early (fails closed).
- The guard text and the task list can be weakened together by a person who edits both build.gradle and check-ci: it guards mistakes, not deliberate evasion.
- ci-scope's `lint`/`compile` trust the lints and owned-errors; their own controls cover them.
- Not covered: the CI run itself on GitHub (the coordinator verifies via the API after the push); a compile of the data/test source sets cascades into errors until main is clean, which fails closed.

## Time
Minutes per session were not tracked in a timelog (this task has no time-log gate); not measured.

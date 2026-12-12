# Proposed gate changes r3, revision 4, revision 4 (T1; answers the third Opus review of HEAD 77af2875, ruling R13-h and the proposal round-1 review with rulings R13-i)

The review (verdict NOT CLEAN: 1 Medium, 8 Low) found no weakened gate. The code fixes are in T1's own files: M1 (owned-errors reported OWNED ERRORS 0 when compileJava FAILED before javac or javac crashed), L1 (check-ci: commented-out result check, if: false, continue-on-error, a push filter, `|& tee`, line continuations, other indentation), L2 (run-gradle strips the compile-errors variable in any letter case), L3 (Info lines: "finding #2", "F-3", "F 4"), L4 (U+001C to U+001E are line breaks), L5 (--max checked before any count is printed), L6 (on a GitHub runner scan-paths takes no needle from the runner environment), L7 (the SEAM_ test overrides need --test-overrides), L8 (comment wording), and R13-h (the final note must say CLEAN or LOW-ONLY: cond:verdict-final). Only the texts below are gate text (R18).

Revision 4 changes versus the first r3: check-ci judges every job and every matching step (decoy step, second job) with an allow-list for if: and continue-on-error (H1, M2), the control reads build.yml with LF endings (M1, verified on a fresh clone with core.autocrlf=true: G15 prints 2/2), SEAM_CLAIMS_DIR stays a real setting and only SEAM_FREE_MB and SEAM_GRADLE_CMD are test-only, planted through an exported env filter (M3, R13-i), the GitHub-runner branch of needles() is planted (M4), "no tracked file changes" compares git status --porcelain and the diff, planted with an untracked file and a README.md write (M5), and the Info filter catches F_2, F(2), F/2, F=2, F*2, finding_2 and finding(3) (L1). Revision 4.4 (R23 polish round: `-   name:` with two or more spaces after the dash is refused (cond:form); java-version-file is refused and every setup-java step needs its own literal `java-version: 17` (cond:java-setup, cond:java-file); 27 marked conditions, 79 planted workflows; G15 text no longer claims "every YAML trick" or "runs the Node checks" and says the check guards against mistakes, not deliberate evasion). Revision 4.3 (R13-j and R13-k: check-ci is now a true allow-list, every refusal is one marked condition, 25 in all, and the check-ci control runs under the mutation sweep; G15 CHECK and EXPECT gain the sweep line; G9 says "touches no tracked or non-ignored untracked file"). Revision 4.2 (R13-j and the round-2 Lows): check-ci accepts only a canonical YAML subset and refuses every other line (table below); a literal java-version 17 only; any single | is a pipe and needs pipefail before it; shell: bash only at the step's key indent; the working-tree snapshot also hashes the bytes of untracked files; the Info filter catches "findings 2 and 3" and "Finding no. 2"; the filterEnv call site is planted in a temp tree with a stub gradlew; and the release control writes no file of the real tree (its detector is planted in a temp git repository). No new check-review condition: the sweep stays at 27/27.

Counts: owned-errors 3/3, run-gradle 4/4 and release 3/3, check-ci 2/2, scan-paths 7/7 and check-review 3/3 are unchanged. The one CHECK/EXPECT change is G11: the check-review sweep goes to 27 marked conditions (`--expect 27`, `MUTATION SWEEP OK 27/27 mutants caught`); `--expect 26` fails with "found 27 markers".

Edits: 12. Applied to a temp copy of plan/: node --check, make-ledgers (22), --check (IN SYNC 22), --control 4/4, shas --write (26), lint 22/22, owns, controls 22/22, fields, paths, control 7/7, effort, gate-lint all passed; stage A (gate-check --reverify of plan/GATES.md in the temp root, with the upstream clone repos/bibliocraft-legacy copied in) MATCHED G0-G11 and G13, G7, G8 and G11 included. T1 and the 20 other ledgers that carry the review gate change (21 ledgers); PLAN.md is untouched.

## Review-note rule (R13-h)
The final G22 note says `Verdict: CLEAN`, or `Verdict: LOW-ONLY` with every finding FIXED or ACCEPTED. `Verdict: NOT CLEAN` is refused even when every finding is closed (R17: the fixes of Critical, High and Medium findings need a fresh review first). Example notes (reviewed commit 77af2875):
````text
Reviewed commit: 77af2875
Reviewer: Opus advisor
Verdict: CLEAN
Info: the diff matches the plan; no gate or test was weakened.
Info: round 2 raised only wording points, all closed below.

Findings:
- F1 (Low) [found 5d96315]: the pipefail check was judged on the whole workflow, not per step | FIXED 4fc676b
- F2 (Low) [found 77af2875]: leftover sample file was not refused | ACCEPTED ruling: Coordinator 4 R13-a, local path scan before each commit and push
````
A NOT CLEAN note, which is a round note that G22 refuses (it is kept in port/notes/T1 only as the round's record, never as review.md):
````text
Reviewed commit: 77af2875
Verdict: NOT CLEAN
Info: two findings of the earlier round, both fixed below.

Findings:
- F1 (Medium) [found 5d96315]: the fix-sha rules accepted a commit older than the finding | FIXED 4fc676b
- F2 (Low) [found 5d96315]: the jar scan skipped deflated entries | FIXED 4fc676b
````

## What check-ci refuses (each planted in the control, 76 workflows, every one with its own message; the control stays 2/2)
Allow-list: after CRLF normalisation the text may hold only printable ASCII and LF; outside block scalars a line is a whole-line comment, `key:`, `key: value` or `- value` with even indentation and exactly one space after the dash; a value never starts with `! & * ? " ' { [ % @ -` or a backtick (the on: list excepted).
| Condition (marked) | Planted shapes |
|---|---|
| ascii | U+2028, U+0085, a BOM and a no-break space before `if: false` |
| form | `? if` with `: false`, `!!str if: false`, `!!str continue-on-error: true`, `"if": false`, `'if': false`, `if : false`, `<<: base`, `? branches`, odd indentation, a second `---` document, `%YAML`, `? branches`/`: [main]` under push |
| valuestart | `name: !!str Build`, `&b`, `*b`, `?`, double and single quotes, `{a: b}`, `[a, b]`, `%x`, `@x`, a backtick, `- - if: false`, an alias list item, a multi-line double-quoted run hiding `if: false`, `continue-on-error: 'true'` |
| comment | `extra: # nightly`, `steps: # x`, `on: workflow_dispatch # not push`, `on: [pull_request] # push` |
| flow | `env: x [a]`, a flow-style job, `env: a {b}` |
| on-inline, push-inline, push-missing, push-value, push-filter, on-missing | an inline `on: workflow_dispatch`, a flow `on:` mapping, `on: [pull_request]`, no push key, push nested under another trigger, `push: x`, a branches filter, no on: block |
| jobheader, job-nosteps, no-job, job-off | `extra: x` at job level, a quoted job id, a job with no steps, no jobs, job-level `if: false` and `continue-on-error: true` |
| java-none, java-not17 | no java-version, Java 21, `${{ matrix.java }}` |
| no-gametest, no-result, result-order, result-always, no-build, no-needle-step | the GameTests step removed, the result check commented out, moved before the GameTests, without `if: always()`, no build step, no path scan step |
| step-off | `if: false`, `continue-on-error: true`, `if: ${{ !true }}`, `if: always() && false` |
| pipefail | missing; only in another step; only in a comment; `|& tee`; after a line continuation; differently indented; `| cat`; `shell: bash` at the wrong indent; `set -o pipefail` after the pipe; a decoy first step; the run in a second job |
| java-setup, java-file | a second setup-java step without `java-version: 17`; `java-version-file: .java-version` |

## Accepted by design (R23 Info; also listed in a comment block at the top of check-ci.mjs; re-read whenever check-ci changes)
- YAML tags and anchors after an extra-space dash (`-   !!str if: false`, `-   &a ...`): crafted input; the extra space is refused anyway.
- A decoy copy of the steps inside a block-scalar body, and Java 17 present only inside a scalar.
- Key case and duplicate keys (`If:`, `Continue-On-Error:`, a duplicate `run:`, `on:`, `push:`, `jobs:` or job id): GitHub most likely rejects these loudly (not verified).
- `run: echo tools/infra/scan-paths.mjs` counted as the path scan, and `set +o pipefail` after `shell: bash`.
- Two text-only narrowings against 77af287: a `# java-version: 21` comment and `run: echo java-version: 21` pass; neither changes the Java used.

## Edits

### 1. G9 text: letter case, unrelated variable, no file touched (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
a compile-errors variable (BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED) set by the caller never reaches it while `--allow-fail` sets it,
````
After:
````text
a compile-errors variable (BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED, in any letter case) set by the caller never reaches it while `--allow-fail` sets it, an unrelated variable survives `--clear-modpack-env` and touches no tracked or non-ignored untracked file (the working tree is unchanged: `git status --porcelain`, the diff and the bytes of untracked files are the same before and after; the detector is planted in a temp git repository with a new untracked file, a write into an existing untracked file and a write to a tracked file);
````

### 2. G10 text: test overrides (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
(each refusal exits 3 or 4 and the stub never starts); it starts when its own chat holds the claim (planted faults in a temp claims folder)'
````
After:
````text
(each refusal exits 3 or 4 and the stub never starts); the free-RAM and Gradle-command test overrides (SEAM_FREE_MB, SEAM_GRADLE_CMD) are dropped unless `--test-overrides` is given while the claims-folder setting (SEAM_CLAIMS_DIR) stays (planted at the call site too: a copy of run-gradle in a temp tree with a stub gradlew, run without `--test-overrides`, starts the default stub and never the SEAM_GRADLE_CMD one); it starts when its own chat holds the claim (planted faults in a temp claims folder)'
````

### 3. G12 text: failed before javac, javac crash (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
refuses as UNKNOWN (exit 3) a log in which compileJava did not run, an empty log,
````
After:
````text
refuses as UNKNOWN (exit 3) a log in which compileJava did not run, an empty log, a compileJava that FAILED with no javac error summary (a dependency or toolchain failure before any source was compiled), a javac crash,
````

### 4. G12 text: --max before output (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
and a non-numeric --max exits 2 (run through the command line on canned logs)'
````
After:
````text
and a non-numeric --max exits 2 before any count is printed (run through the command line on canned logs)'
````

### 5. G13 text: CI has no needles (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
the username also inside a deflated jar entry', c:
````
After:
````text
the username also inside a deflated jar entry; on a GitHub runner (GITHUB_ACTIONS=true) no needle is taken from the runner environment and anywhere else one is (the owner name is never stored on GitHub, ruling R13-a), so the local scan before each commit and push is the guard', c:
````

### 6. G15 text: stricter workflow rules (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
the CI workflow builds with Java 17 on every push, runs runGameTestServer and checks its result, and runs the Node checks (silent-override lint, residue, path scan); planted faults: a workflow on Java 21 and one without the GameTest step are refused, and so is one whose piped GameTest step has no pipefail (missing, only in another step or only in a comment);
````
After:
````text
the CI workflow builds with a literal Java 17 on every push (a bare push: trigger, no branch, path or tag filter, none nested under another trigger), runs runGameTestServer and checks its result afterwards under if: always(), and has steps that mention the silent-override lint, the residue scan and the path scan, in every job and every matching step, none of them switched off or allowed to fail (an allow-list: no if: except exactly always(), continue-on-error absent or false, at job and step level); the check is not a YAML parser and refuses every workflow line outside an accepted subset: the text must be printable ASCII plus LF, and outside run: block scalars every line is a whole-line comment, a plain key, key: value or - value with even indentation and exactly one space after the dash (two or more are refused), a value never starts with ! & * ? " \' { [ % @ - or a backtick, there are no trailing comments, no flow values, no inline on: other than push or a list of plain names, no non-header line at job level, and a job needs a plain steps: or uses:; a piped GameTest step (any single |, not only | tee) needs pipefail before the pipe (shell: bash at the step\'s own key indent, or set -o pipefail); the check has 27 marked conditions, each caught by the mutation sweep, and the control plants 79 workflow faults, each refused with its own message, among them: a workflow on Java 21 or a matrix java-version, a workflow without the GameTest step, a piped GameTest step without pipefail (missing, only in another step, only in a comment, shell: bash at the wrong indent, set -o pipefail after the pipe, `|& tee`, after a line continuation, in a differently indented file, in a decoy step before it or in a second job), a result check commented out or without if: always() or placed before the GameTests, a job or required step switched off or allowed to fail (job-level if: false or continue-on-error, a quoted true, a negated true, always() && false, if: false), a push trigger with a filter, a value or nested under another trigger, and the layouts a mistaken edit could use to hide a switch-off (a non-ASCII line separator, `? if` and `: false`, `!!str if: false`, quoted, spaced and merge keys, a second --- document or %YAML, a multi-line quoted run, anchors and aliases, flow-style jobs and steps, trailing comments on job headers, steps: and on:); java-version-file is refused and every setup-java step needs its own literal java-version: 17; the check guards against mistakes, not deliberate evasion (an accepted-by-design list sits at the top of check-ci.mjs);
````

### 7. G11 text: NOT CLEAN refused (R13-h) (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
NOT CLEAN and LOW-ONLY refuse `No findings.` (which may stand once only), LOW-ONLY refuses Critical, High and Medium findings, and every finding must be FIXED or ACCEPTED
````
After:
````text
a NOT CLEAN note is refused even when every finding is closed (R17: the fixes of Critical, High and Medium findings need a fresh review, so the final note says CLEAN or LOW-ONLY), LOW-ONLY refuses `No findings.` (which may stand once only) and Critical, High and Medium findings, and every finding must be FIXED or ACCEPTED
````

### 8. G11 text: 27 conditions (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
each of the 26 marked conditions
````
After:
````text
each of the 27 marked conditions
````

### 9. G11 CHECK: --expect 27 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
--expect 26'
````
After:
````text
--expect 27'
````

### 10. G11 EXPECT: 27/27 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
MUTATION SWEEP OK 26\\/26
````
After:
````text
MUTATION SWEEP OK 27\\/27
````

### 11. review gate text: CLEAN or LOW-ONLY (R13-h) (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
NOT CLEAN and LOW-ONLY refuse "No findings.", LOW-ONLY refuses Critical, High and Medium findings, and every other line is refused
````
After:
````text
the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
````

### 12. G15 CHECK and EXPECT: the check-ci mutation sweep (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
c: 'node tools/infra/check-ci.mjs && node tools/infra/check-ci.mjs --control', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2/'
````
After:
````text
c: 'node tools/infra/check-ci.mjs && node tools/infra/check-ci.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-ci.mjs --expect 27', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 27\\/27 mutants caught/'
````

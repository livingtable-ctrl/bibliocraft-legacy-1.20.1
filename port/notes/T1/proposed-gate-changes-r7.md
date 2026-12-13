# Proposed gate changes r7 (T1: review of 31c43f79, F1 and F2 Medium, F3-F6 Low)

Written against the CURRENT plan/tools/make-ledgers.mjs (sha256 c7015313f488). Edits: 4. Ruling R13-n. Tested in a temp root with the upstream clone: all edits apply once, IN SYNC 22, make-ledgers 4/4, SHAS 26, lint 22/22, controls 22/22, gate-lint OK, stage A MATCHED G0-G11 and G13. The T1 ledger and the 20 review-gate ledgers change.

## What changed in code (no gate text unless listed below)
- F1 (run-gradle.mjs): VALUE_OPTIONS gained --warning-mode, --priority, --include-build, --project-cache-dir, --dependency-verification; the log of the same name is deleted before a run; the control plants the six option forms (log name compileJava, runClient, build ...) and a stale log that must be replaced. run-gradle control stays 4/4 (the new checks sit in its fourth case).
- F2 (b) check-ci: cond:compile-errors-env refuses BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED anywhere in a workflow (workflow, job or step env; planted three times). F2 (a) forge/build.gradle throws a GradleException when GITHUB_ACTIONS is true and the variable is set; check-ci reads forge/build.gradle (guardProblems, cond:guard-present) and refuses it when the guard or its throw is missing or the GITHUB_ACTIONS test is replaced; the control plants each removal. The check proves the text of the guard, not that Gradle refuses (that is proven at T18). Sweep: 33 markers (31 + 2), not 32, because both parts of F2 are marked conditions; control: 124 planted workflows.
- F3 (check-review): a hex word of 7 or more characters is removed before the F-number test, so any commit sha is exempt; planted passing: `Info: upstream f3685882`, `Info: upstream f123456 and 3a2b1c4d`, `Info: fixed in f3a2b1c`; planted refused: `Info: F3 is still open`, `Info: F12 is open`. The check-review sweep stays 28.
- Polish round: run-gradle VALUE_OPTIONS also has -F, -M, -P, -D, --project-prop, --system-prop, --configuration-cache-problems, --write-verification-metadata and --update-locks (planted `-F lenient`, `-P x=y`, `-D a=b`, `--update-locks g:a`, each giving build); the stale log is deleted ABOVE the claim and RAM checks, and a refused run (exit 3) must leave no stale same-name log (removing the rmSync makes the control fail 3/4). Accepted by design (Info): `F1234567` and `finding 1234567` pass (hex words of 7+); a lowercase env key, a build.gradle guard hidden in a /* */ comment or dead block, and how compileErrorsExpected is defined (the guard check is text-only). No gate text and no count changes.
- F4: the check-review control also plants an uncommitted time log and a git-ignored file as passing.
- F5: the `continue-on-error: 'true'` plant is labelled valuestart, matching its message.
- F6: RESUME.md refreshed.
- Info: accepted-by-design lists unchanged; the guard check is text-only by design.

## Edits

### 1. G15 CHECK and EXPECT: 33 markers (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
check-ci.mjs --expect 31', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 31\\/31 mutants caught/'
````
After:
````text
check-ci.mjs --expect 33', e: '/CI CONFIG OK[\\s\\S]*CONTROL OK check-ci 2\\/2[\\s\\S]*MUTATION SWEEP OK 33\\/33 mutants caught/'
````

### 2. G15 text: compile-errors switch and the build.gradle guard, 33 / 124 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
the check has 31 marked conditions, each caught by the mutation sweep, and the control plants 121 workflow faults
````
After:
````text
a workflow that sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED anywhere (workflow, job or step env) is refused, and the check also reads forge/build.gradle and refuses it unless it holds the guard that throws when GITHUB_ACTIONS is true and that variable is set (the text of the guard is checked, the build is not run); the check has 33 marked conditions, each caught by the mutation sweep, and the control plants 124 workflow faults
````

### 3. G11 text (F3): exactly what is exempt (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
hold no F number (a commit sha that merely starts with f and a digit is not one), no "finding <n>" and no level word, in any letter case), then
````
After:
````text
hold no F number (a hex word of 7 or more characters, such as a commit sha, is removed before this test and is not read as one), no "finding <n>" and no level word, in any letter case), then
````

### 4. G22 text (F3): exactly what is exempt (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
hold no F number (a commit sha that merely starts with f and a digit is not one), no "finding <n>" and no level word, in any letter case), and a last
````
After:
````text
hold no F number (a hex word of 7 or more characters, such as a commit sha, is removed before this test and is not read as one), no "finding <n>" and no level word, in any letter case), and a last
````

# Proposed gate changes r6 (T1: review of e75ad288, M1 Medium, L1 and L3 Low)

Written against the CURRENT plan/tools/make-ledgers.mjs (sha256 a56f866692fd). Edits: 6. Ruling R13-m (M1). Tested in a temp root with the upstream clone: all edits apply once, IN SYNC 22, make-ledgers 4/4, SHAS 26, lint 22/22, controls 22/22, gate-lint OK, stage A MATCHED G0-G11 and G13. The T1 ledger and the 20 review-gate ledgers change (G11 only in T1; the G22-type review gate in the others).

## What changed in the tools
- check-review (cond:dirty, the 28th marker): the note is also refused when `git status --porcelain -- <owned pathspec>` is non-empty (an uncommitted edit or a new untracked file of an owned path). The pathspec already excludes the task's notes, time log and ledger folder, so the normal flow passes. Planted: an uncommitted owned-file edit, a new untracked owned file; planted as passing: an uncommitted review.md and ledger evidence (cleanFlow). The control stays 3/3.
- L3: the Info/Reviewer F-number pattern is now `/(?<![A-Za-z0-9])F[^A-Za-z0-9]{0,3}\d+(?![0-9a-f])/i`. Planted as refused: `Info: F3 is still open`, `Info: F12 is open`; planted as passing: `Info: fixed in f3a2b1c`.
- L2: RESUME.md refreshed (hashes, r5 applied and committed in e75ad288).
- Polish round: `git status` runs with `--untracked-files=normal` (a local status.showUntrackedFiles=no cannot hide an untracked owned file); the check-review header names the uncommitted-change rule and the sha exception; the check-ci header names the dash rule; accepted by design (Info): `F3a` and `F12abc` pass the sha guard.
- L1 is G15's text: "nor a dash followed by a space" (the code refuses only `- `; a value such as -Xmx3g passes).

## Edits

### 1. G11 CHECK and EXPECT: 28 markers (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
check-review.mjs --expect 27', e: '/CONTROL OK check-review 3\\/3[\\s\\S]*MUTATION SWEEP OK 27\\/27 mutants caught/'
````
After:
````text
check-review.mjs --expect 28', e: '/CONTROL OK check-review 3\\/3[\\s\\S]*MUTATION SWEEP OK 28\\/28 mutants caught/'
````

### 2. G11 text: no uncommitted owned change, 28 marked conditions (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
be in HEAD\'s history and still be HEAD for the owned paths; the mutation sweep removes each of the 27 marked conditions
````
After:
````text
be in HEAD\'s history and still be HEAD for the owned paths, and the owned paths must have no uncommitted change (an uncommitted edit or new file of an owned path is refused; an uncommitted note, time log or ledger, or a git-ignored file, is not); the mutation sweep removes each of the 28 marked conditions
````

### 3. G11 text: a sha is not an F number (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
hold no F number, no "finding <n>" and no level word, in any letter case), then
````
After:
````text
hold no F number (a commit sha that merely starts with f and a digit is not one), no "finding <n>" and no level word, in any letter case), then
````

### 4. G22 text: a sha is not an F number (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
hold no F number, no "finding <n>" and no level word, in any letter case), and a last
````
After:
````text
hold no F number (a commit sha that merely starts with f and a digit is not one), no "finding <n>" and no level word, in any letter case), and a last
````

### 5. G22 review-gate text: uncommitted owned edits refused (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
names the reviewed commit (still HEAD for the owned paths), states the verdict
````
After:
````text
names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict
````

### 6. G15 text (L1): dash and space (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
% @ - or a backtick, there ar
````
After:
````text
% @ or a backtick (nor a dash followed by a space, nor a lone dash), there ar
````

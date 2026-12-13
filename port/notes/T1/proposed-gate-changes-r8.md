# Proposed gate changes r8 (T1: review of ea537880, LOW-ONLY, one polish round)

Written against the CURRENT plan/tools/make-ledgers.mjs (sha256 9ba281b5c4e0). Edits: 3. Tested in a temp root with the upstream clone: all edits apply once, IN SYNC 22, make-ledgers 4/4, SHAS 26, lint 22/22, controls 22/22, stage A MATCHED G0-G11 and G13. The T1 ledger and the 20 review-gate ledgers change (G8 only in T1). No marker count changes.

- L1 (G8 text): the release jar is hashed only for tasks other than T1 (`--task T1` excludes :forge:reobfJar).
- L2 (G11 and G22 text): the hex-word rule covers all three Info/Reviewer tests (F number, "finding <n>", level word); and the gates now say the checker guards against mistakes, not deliberate evasion (R23), naming the accepted-by-design list at the top of check-review.mjs.
- L3 (comments, code): the build.gradle and check-ci.mjs comments no longer say a repository or organisation variable reaches the build on its own; they name an env built from an expression, $GITHUB_ENV and a self-hosted runner.
- RESUME.md refreshed. Note (not a defect): no gate proves distributionSha256Sum; the first fresh CI download does (T18).

## Edits

### 1. G11 text (L2): the hex-word rule covers all three tests; mistakes, not deliberate evasion (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
hold no F number (a hex word of 7 or more characters, such as a commit sha, is removed before this test and is not read as one), no "finding <n>" and no level word, in any letter case), then
````
After:
````text
hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), then
````

### 2. G22 text (L2): the same (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
hold no F number (a hex word of 7 or more characters, such as a commit sha, is removed before this test and is not read as one), no "finding <n>" and no level word, in any letter case), and a last
````
After:
````text
hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last
````

### 3. G8 text (L1): the release jar is hashed only for tasks other than T1 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
the dev jar and the reobfuscated release jar are both hashed, and `--task T1` builds the resources-only jar
````
After:
````text
the dev jar is hashed, and the reobfuscated release jar too for any task other than T1 (`--task T1` builds the resources-only jar and excludes :forge:reobfJar)
````

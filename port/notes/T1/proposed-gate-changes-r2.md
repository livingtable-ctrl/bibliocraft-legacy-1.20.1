# Proposed gate changes r2, revision 6 (T1; answers rounds 2 to 5, rulings R13-b to R13-g)

Source: the fresh Opus advisor review of commit 1b754e9d (findings M1-M4, L1-L10), Coordinator 4's round-1 to round-5 reviews of this file. The code is in T1's own files; only the texts, CHECK and EXPECT below are gate text, so they are the coordinator's (R18). Every "before" occurs exactly once in plan/tools/make-ledgers.mjs; the 8 edits were applied to a temp copy of plan/: node --check, make-ledgers (22 ledgers), --check (LEDGERS IN SYNC 22), --control 4/4, check-plan shas --write (LEDGER SHAS OK 26 files), lint 22/22, owns, controls 22/22, fields 32.2, paths, control 7/7, effort +8.2 and gate-lint passed. PLAN.md is unchanged; 21 ledgers change (T1 and 20 that carry the review gate), so LEDGER-SHAS.txt changes in 21 lines.

Only edit 4 changes a CHECK and an EXPECT: G11 also runs the check-review mutation sweep over its 26 marked conditions (`MUTATION SWEEP OK 26/26 mutants caught`); the control count stays 3/3. Revision 6 adds R13-g (bidirectional controls are kept, so a Reviewer or Info line holding one is refused; an RLO Info line is planted) and the round-5 polish. Revision 5 added R13-e (the normaliser is three marked lines, cond:norm-nfkc, cond:norm-ignorable, cond:norm-breaks, each with planted faults: fullwidth, CGJ and word-joiner level words, the U+0085 and U+2028 hidden-finding lines, and a fullwidth-written correct note that must pass), R13-f (Reviewer and Info lines must be printable ASCII, cond:header-ascii, planted with a combining mark, a Cyrillic letter and an Arabic-Indic digit), 26 conditions (--expect 25 fails), and the DI deletion, trailing-space trim and blank lines after `Findings:` described in edits 4 and 8. Revision 4 added R13-c (the Reviewer line gets the Info filter, cond:reviewer-clean, so 22 conditions; --expect 21 fails), R13-d (level-word and F-number regexes case-insensitive, \p{Default_Ignorable_Code_Point} deleted too), a repeated `No findings.` refused, a trailing section no longer reported as "beside findings", edit 8 "states the verdict" with the full closed format, and examples that both pass the CLI. Revision 3 (R13-b): the WHOLE note is a closed format (normalise, header allow-list, `Findings:` as the last section, verdict rules); the texts of edits 4 and 8 describe that format and no longer list refused shapes.

## The review-note format (closed; a breaking change for old notes)
The checker first normalises the text: one leading BOM stripped, NFKC, every Unicode format character (\p{Cf}, a BOM too) and default-ignorable code point deleted (bidirectional controls are kept, so a Reviewer or Info line holding one is refused), U+2028, U+2029, U+0085, VT and FF turned into line breaks, trailing spaces trimmed, lines split on CRLF, CR, LF, U+2028, U+2029, U+0085, VT and FF. It then accepts exactly these line types, in this order, and refuses every other line, naming it:
1. `Reviewed commit: <7-40 hex>` as the first non-blank line;
2. `Reviewer: <text>`, optional;
3. `Verdict: CLEAN` or `Verdict: NOT CLEAN` or `Verdict: LOW-ONLY`, nothing more on the line;
4. any number of `Info: <text>` lines; the Reviewer and Info lines are printable ASCII only and may hold no F<n>, no "finding <n>" and no word Critical, High, Medium or Low (any letter case);
5. blank lines;
6. `Findings:` exactly once, the last section, then only lines of the form `- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>` or `... | ACCEPTED ruling: <who, what>` (one physical line each), or the single line `No findings.`

Verdict rules: NOT CLEAN and LOW-ONLY refuse `No findings.` (which may stand once only); LOW-ONLY refuses a Critical, High or Medium line; and the reading implemented for CLEAN is "every finding listed is closed": every finding of ANY note must be FIXED (a port commit newer than the found-at commit, in HEAD's history, not upstream history, touching the owned paths) or ACCEPTED (ruling of 10 or more characters), so a note with an open finding is refused whatever its verdict. A NOT CLEAN note lists the findings of the earlier round, each closed by a fix the reviewed commit already contains; a note with an open finding fails until the fix is reviewed again. A CLEAN note has either `No findings.` or only closed findings. Informational notes carry no F number: they are Info: lines.

Reviewed commit is the commit the advisor reviewed and must still be HEAD for the owned paths; the FIXED commits are no newer than it (they are the fixes the reviewed commit already contains), and each is newer than the commit that found the finding.

Full CLEAN example (passes the CLI at 1b754e9):
````text
Reviewed commit: 1b754e9
Reviewer: Opus advisor
Verdict: CLEAN
Info: the diff matches the plan; no gate or test was weakened.
Info: round 2 raised only wording points, all closed below.

Findings:
- F1 (Low) [found 5d96315]: the pipefail check was judged on the whole workflow, not per step | FIXED 4fc676b
- F2 (Low) [found 1b754e9]: leftover sample file was not refused | ACCEPTED ruling: Coordinator 4 R13-a, local path scan before each commit and push
````
Full NOT CLEAN example (passes the CLI at 1b754e9; the findings are those of the earlier round, each closed by a commit the reviewed commit contains):
````text
Reviewed commit: 1b754e9
Verdict: NOT CLEAN
Info: two findings of the earlier round, both fixed below.

Findings:
- F1 (Medium) [found 5d96315]: the fix-sha rules accepted a commit older than the finding | FIXED 4fc676b
- F2 (Low) [found 5d96315]: the jar scan skipped deflated entries | FIXED 4fc676b
````
A note in the old format (a quoted verdict, no Findings: line, no [found <sha>]) is refused, so every task writes the new format.
R13-a (L5) is cited as `| ACCEPTED ruling: Coordinator 4 R13-a, local path scan before each commit and push`.

## Edits

### 1. G8 text: leftover sample refused (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
must fail part 2 the same way; any other task (T18)
````
After:
````text
must fail part 2 the same way, and a leftover sample forge/modpack.gradle from an interrupted run is refused before Gradle starts; any other task (T18)
````

### 2. G9 text: compile-errors variable (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
the variable reaches the stub without the flag and not with it, the log file appears
````
After:
````text
the variable reaches the stub without the flag and not with it, a compile-errors variable (BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED) set by the caller never reaches it while `--allow-fail` sets it, the log file appears
````

### 3. G10 text: through the command line (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
when the claim file is unreadable; it starts when its own chat holds the claim (planted faults in a temp claims folder)'
````
After:
````text
when the claim file is unreadable, each run through its command line with a stub Gradle (each refusal exits 3 or 4 and the stub never starts); it starts when its own chat holds the claim (planted faults in a temp claims folder)'
````

### 4. G11 text, CHECK and EXPECT (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
one with an unfixed finding (planted in temp notes)', c: 'node tools/infra/check-review.mjs --control', e: 'CONTROL OK check-review 3/3'
````
After:
````text
one with an unfixed finding (planted in temp notes); the note is a closed format and everything else is refused: it is normalised first (NFKC; Unicode format characters, a BOM too, and default-ignorable code points deleted (bidirectional controls are kept, so a Reviewer or Info line holding one is refused); U+2028, U+2029, U+0085, VT and FF turned into line breaks; lines split on CRLF, CR and LF; trailing spaces trimmed), then it is exactly `Reviewed commit: <sha>` as its first non-blank line, an optional `Reviewer: <text>` line, one `Verdict: CLEAN`, `Verdict: NOT CLEAN` or `Verdict: LOW-ONLY` line, any number of `Info: <text>` lines (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case), then `Findings:` exactly once as the last section, followed (blank lines aside) only by lines of the form "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" or "... | ACCEPTED ruling: <who, what>" (one physical line each), or by the single line `No findings.`; verdict rules: NOT CLEAN and LOW-ONLY refuse `No findings.` (which may stand once only), LOW-ONLY refuses Critical, High and Medium findings, and every finding must be FIXED or ACCEPTED (an ACCEPTED ruling needs 10 or more characters); a FIXED commit counts only if it exists, is in HEAD\'s history, is not upstream history, is a port commit newer than the found-at commit and touches the owned paths; the found-at commit must exist and be in the reviewed commit\'s history; the reviewed commit must exist, be in HEAD\'s history and still be HEAD for the owned paths; the mutation sweep removes each of the 26 marked conditions and every mutant must make the control fail', c: 'node tools/infra/check-review.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-review.mjs --expect 26', e: '/CONTROL OK check-review 3\\/3[\\s\\S]*MUTATION SWEEP OK 26\\/26 mutants caught/'
````

### 5. G12 text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
and refuses a log in which compileJava did not run', c: 'node tools/owned-errors.mjs --control'
````
After:
````text
and refuses as UNKNOWN (exit 3) a log in which compileJava did not run, an empty log, an error line javac counts that the parser cannot read, a log whose javac error total (the sum of the `N errors` lines of every compile task) disagrees with the parse, and a truncated error list; a log with several compile tasks is counted against the sum of their summaries, and a non-numeric --max exits 2 (run through the command line on canned logs)', c: 'node tools/owned-errors.mjs --control'
````

### 6. G13 text: jar entries (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
and the scanner catches each planted form', c:
````
After:
````text
and the scanner catches each planted form, the username also inside a deflated jar entry', c:
````

### 7. G15 text: pipefail, CRLF (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
planted faults: a workflow on Java 21 and one without the GameTest step are refused'
````
After:
````text
planted faults: a workflow on Java 21 and one without the GameTest step are refused, and so is one whose piped GameTest step has no pipefail (missing, only in another step or only in a comment); the check gives the same answer on an LF and a CRLF checkout'
````

### 8. review gate text (every ledger that has it) (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
quotes the verdict, and every finding has a fix commit or an accepted ruling`, c: `node tools/infra/check-review.mjs
````
After:
````text
states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); NOT CLEAN and LOW-ONLY refuse "No findings.", LOW-ONLY refuses Critical, High and Medium findings, and every other line is refused`, c: `node tools/infra/check-review.mjs
````

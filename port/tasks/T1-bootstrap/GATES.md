# Gates: T1 Port repo, toolchain and infrastructure scripts

OWNS: **, port/tasks/T1-bootstrap/**, port/timelog/T1.md, port/notes/T1/**

Scope: Create the port repository from upstream history at 52b2346, move upstream `src/` to `forge/src/` unchanged, add the MultiLoader-Template 1.20.1 build (ModDevGradle legacyforge 2.0.x, Forge 47.4.x, Parchment 1.20.1 2023.09.03, Java 17, Seam Kit 0.1.0+1.20.1 from `libs/`), every dependency the later tasks need (JEI 15.75.0.244 API compile-only and runtime in dev, Buzzier Bees 6.0.x and Blueprint 7.1.x for dev runs and the datagen classpath), the run configurations client, server, data and gameTestServer (with the test source set), a hook in forge/build.gradle that applies `forge/modpack.gradle` only when the Gradle property `-Pbibliocraft.modpack` is set (T19 owns that one file; without the property it is never read), and the build prints `modpack hook: on` or `modpack hook: off` at configuration so every log shows the state, `mods.toml`, the SRG-named access transformer (upstream's 8 lines plus the port's own line opening `DispenserBlock.DISPENSER_REGISTRY` for T11, coordinator ruling M4), CI, the infrastructure scripts under `tools/` (`run-gradle.mjs` reads the claim folder from `SEAM_CLAIMS_DIR`, default `../../../coordination`, so worktrees work, and forwards `-Dbibliocraft.*` properties to the game JVM of run tasks), and move this plan and the frozen `tests/COVERAGE.md` into `port/`. T1 is the only task that owns the build files; a later change to them is a request to the coordinator. Stage B, wave 0. Needs: Owner answers (2026-12-11, "All Recommended"): Q1 mod id `bibliocraft`, Q2 name "Bibliocraft Legacy" marked "Unofficial 1.20.1 port", Q3 public repo `livingtable-ctrl/bibliocraft-legacy-1.20.1`, Q4 new repo (not a fork) with upstream history to 52b2346, Q5 version `1.20.1-1.6.6-port.1`, Q9 downloads; still needed: the owner's own yes in T1's chat to create the repo (R4). Model Sonnet / medium (R1), tier judgment, 3.25 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T1-bootstrap/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T1-bootstrap/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the repository is built on upstream history: 52b2346a13ca9406a0ff3c24c07dfd6e4414d159 is an ancestor of HEAD
  CHECK: git merge-base --is-ancestor 52b2346a13ca9406a0ff3c24c07dfd6e4414d159 HEAD && echo UPSTREAM BASE OK
  EXPECT: UPSTREAM BASE OK
  EVIDENCE: pending

- [ ] G2: every upstream file of 52b2346 `src/**` is present under `forge/src/**` with the identical blob, apart from the files the toolchain must replace (listed in port/notes/T1/replaced.md with a reason each)
  CHECK: node tools/infra/check-move.mjs
  EXPECT: MOVE OK
  EVIDENCE: pending

- [ ] G3: planted fault: check-move fails on a temp copy with one byte changed and on one with a file deleted, and passes on a clean copy
  CHECK: node tools/infra/check-move.mjs --control
  EXPECT: CONTROL OK 2/2
  EVIDENCE: pending

- [ ] G4: Gradle resolves Minecraft 1.20.1, Forge 47.4.x (>= 47.4.0), Parchment 1.20.1-2023.09.03, the three Seam Kit 0.1.0+1.20.1 jars, JEI 15.75.0.244 (API and runtime), Buzzier Bees 6.0.x and Blueprint 7.1.x with a Java 17 toolchain, and the runClient, runServer, runData and runGameTestServer tasks exist (read from the resolved dependency report and the task list, not from the build files); planted faults: a canned report missing Forge 47.4 and one with Java 21 are refused
  CHECK: node tools/infra/check-toolchain.mjs --task T1 && node tools/infra/check-toolchain.mjs --control
  EXPECT: /TOOLCHAIN OK[\s\S]*CONTROL OK check-toolchain 2\/2/
  EVIDENCE: pending

- [ ] G5: the three Seam Kit jars in libs/ have the sha256 of the assets of the GitHub release v0.1.0+1.20.1 (digests fetched from the release API at check time); planted fault: a jar with one byte changed is refused
  CHECK: node tools/infra/check-libs.mjs && node tools/infra/check-libs.mjs --control
  EXPECT: /LIBS OK 3 jars[\s\S]*CONTROL OK check-libs/
  EVIDENCE: pending

- [ ] G6: mods.toml declares modId `bibliocraft` (Q1), displayName "Bibliocraft Legacy" with "Unofficial 1.20.1 port" in the description (Q2), version `1.20.1-1.6.6-port.1` (Q5), license MIT, upstream credits and authors, an issueTrackerURL and displayURL pointing at https://github.com/livingtable-ctrl/bibliocraft-legacy-1.20.1 (Q3, never upstream's); README.md says the port is unofficial, credits upstream and Nuchaz, and states that book, clipboard and catalog contents do not carry into the official 1.21.1 mod (Q7); Forge [47.4,), Minecraft [1.20.1,1.20.2), and seamkit [0.1,0.2) mandatory on BOTH sides; jarJar uses the same range; planted faults: an upstream issue-tracker link, a wrong mod id, a version without the port suffix and a wrong seamkit range are refused
  CHECK: node tools/infra/check-metadata.mjs && node tools/infra/check-metadata.mjs --control
  EXPECT: /METADATA OK[\s\S]*CONTROL OK check-metadata 4\/4/
  EVIDENCE: pending

- [ ] G7: the access transformer holds upstream's 8 entries plus the port's `DispenserBlock.DISPENSER_REGISTRY` line, each class plus SRG member name, and each SRG name resolves in the Forge 47 mappings the build downloaded; planted fault: a Mojang-named member line is refused
  CHECK: node tools/infra/check-at.mjs --task T1 && node tools/infra/check-at.mjs --control
  EXPECT: /AT OK 9 entries[\s\S]*CONTROL OK check-at/
  EVIDENCE: pending

- [ ] G8: the modpack hook is off by default and isolated: (1) a default build, run with nothing stripped or overridden, prints `modpack hook: off`; the checker requires `bibliocraft.modpack` to be ABSENT from every gradle.properties the build reads and from the environment (`ORG_GRADLE_PROJECT_bibliocraft.modpack`), and fails if it finds it, rather than removing it; (2) with a sample forge/modpack.gradle present, the built jar sha256, the resolved `runtimeClasspath` and the classpath of each non-modpack run configuration (client, server, data, gameTestServer) are identical with and without `-Pbibliocraft.modpack`; planted faults: `bibliocraft.modpack=true` in gradle.properties must fail part 1, and a sample modpack.gradle that adds an `implementation` dependency must fail part 2 through the classpath comparison (the jar bytes do not change, so the jar sha alone cannot catch it); a sample that adds to a run's `additionalRuntimeClasspath` must fail part 2 the same way, and a leftover sample forge/modpack.gradle from an interrupted run is refused before Gradle starts; any other task (T18) runs the same check on the full compiled tree under its own claim, so its control runs Gradle as that task with nothing excluded and asserts the jar holds .class files; the dev jar and the reobfuscated release jar are both hashed, and `--task T1` builds the resources-only jar
  CHECK: node tools/infra/check-modpack-isolation.mjs --task T1 && node tools/infra/check-modpack-isolation.mjs --task T1 --control
  EXPECT: /modpack hook: off[\s\S]*MODPACK HOOK ISOLATED jar, runtimeClasspath, 4 run classpaths[\s\S]*CONTROL OK check-modpack-isolation 4\/4/
  EVIDENCE: pending

- [ ] G9: the release-build helpers exist and can fail: run-gradle writes its full output to `build/logs/<task>-<gradle task name>.log` (so `--task T20 :forge:build` writes build/logs/T20-build.log), and `--clear-modpack-env` removes only `ORG_GRADLE_PROJECT_bibliocraft.modpack` from the Gradle process environment and touches no file; `check-modpack-isolation.mjs --log-says-off <log>` prints MODPACK HOOK OFF only when the log has `modpack hook: off` and no `modpack hook: on`; planted faults (with a stub Gradle that echoes its environment): the variable reaches the stub without the flag and not with it, a compile-errors variable (BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED) set by the caller never reaches it while `--allow-fail` sets it, the log file appears at that path, and canned logs saying `on` or missing the line both fail
  CHECK: node tools/run-gradle.mjs --control-release && node tools/infra/check-modpack-isolation.mjs --control-log
  EXPECT: /CONTROL OK run-gradle release 3\/3[\s\S]*CONTROL OK log-says-off 2\/2/
  EVIDENCE: pending

- [ ] G10: run-gradle refuses to start when the Gradle claim names another chat, when free RAM is below the RAM-rule threshold, and when the claim file is unreadable, each run through its command line with a stub Gradle (each refusal exits 3 or 4 and the stub never starts); it starts when its own chat holds the claim (planted faults in a temp claims folder)
  CHECK: node tools/run-gradle.mjs --control
  EXPECT: CONTROL OK run-gradle 4/4
  EVIDENCE: pending

- [ ] G11: check-review refuses a review note with no verdict, one naming a commit that is no longer HEAD for the owned paths, and one with an unfixed finding (planted in temp notes); the note is a closed format and everything else is refused: it is normalised first (NFKC; Unicode format characters, a BOM too, and default-ignorable code points deleted (bidirectional controls are kept, so a Reviewer or Info line holding one is refused); U+2028, U+2029, U+0085, VT and FF turned into line breaks; lines split on CRLF, CR and LF; trailing spaces trimmed), then it is exactly `Reviewed commit: <sha>` as its first non-blank line, an optional `Reviewer: <text>` line, one `Verdict: CLEAN`, `Verdict: NOT CLEAN` or `Verdict: LOW-ONLY` line, any number of `Info: <text>` lines (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case), then `Findings:` exactly once as the last section, followed (blank lines aside) only by lines of the form "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" or "... | ACCEPTED ruling: <who, what>" (one physical line each), or by the single line `No findings.`; verdict rules: NOT CLEAN and LOW-ONLY refuse `No findings.` (which may stand once only), LOW-ONLY refuses Critical, High and Medium findings, and every finding must be FIXED or ACCEPTED (an ACCEPTED ruling needs 10 or more characters); a FIXED commit counts only if it exists, is in HEAD's history, is not upstream history, is a port commit newer than the found-at commit and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history; the reviewed commit must exist, be in HEAD's history and still be HEAD for the owned paths; the mutation sweep removes each of the 26 marked conditions and every mutant must make the control fail
  CHECK: node tools/infra/check-review.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-review.mjs --expect 26
  EXPECT: /CONTROL OK check-review 3\/3[\s\S]*MUTATION SWEEP OK 26\/26 mutants caught/
  EVIDENCE: pending

- [ ] G12: owned-errors counts javac errors only inside the given OWNS globs: on a canned javac log it reports the planted owned error and ignores the planted foreign one, and refuses as UNKNOWN (exit 3) a log in which compileJava did not run, an empty log, an error line javac counts that the parser cannot read, a log whose javac error total (the sum of the `N errors` lines of every compile task) disagrees with the parse, and a truncated error list; a log with several compile tasks is counted against the sum of their summaries, and a non-numeric --max exits 2 (run through the command line on canned logs)
  CHECK: node tools/owned-errors.mjs --control
  EXPECT: CONTROL OK owned-errors 3/3
  EVIDENCE: pending

- [ ] G13: no tracked file holds the owner's Windows username or a local user path (the username comes from the environment, never from a file), and the scanner catches each planted form, the username also inside a deflated jar entry
  CHECK: node tools/infra/redact-evidence.mjs && node tools/infra/scan-paths.mjs && node tools/infra/scan-paths.mjs --control
  EXPECT: /PATH SCAN OK[\s\S]*CONTROL OK scan-paths/
  EVIDENCE: pending

- [ ] G14: no ledger evidence line holds an absolute working directory: the unlazy checker writes `cwd=<absolute path>` into every evidence line, and redact-evidence replaces it with `cwd=<project root>` after each run (R16 ruling); planted unredacted cwd fields are caught, and a username planted in a non-cwd field (shell=, path=) is neither masked by redaction nor passes the check, because `--check` scans every field of every evidence line with the needles scan-paths uses
  CHECK: node tools/infra/redact-evidence.mjs && node tools/infra/redact-evidence.mjs --check && node tools/infra/redact-evidence.mjs --control
  EXPECT: /REDACTION OK[\s\S]*CONTROL OK redact-evidence 3\/3/
  EVIDENCE: pending

- [ ] G15: the CI workflow builds with Java 17 on every push, runs runGameTestServer and checks its result, and runs the Node checks (silent-override lint, residue, path scan); planted faults: a workflow on Java 21 and one without the GameTest step are refused, and so is one whose piped GameTest step has no pipefail (missing, only in another step or only in a comment); the check gives the same answer on an LF and a CRLF checkout
  CHECK: node tools/infra/check-ci.mjs && node tools/infra/check-ci.mjs --control
  EXPECT: /CI CONFIG OK[\s\S]*CONTROL OK check-ci 2\/2/
  EVIDENCE: pending

- [ ] G16: port/ holds this plan: PLAN.md, API-DELTA.md, tools/measure-delta.mjs, tests/COVERAGE.md and every task ledger byte-identical to the coordinator-accepted copies listed with their sha256 in port/LEDGER-SHAS.txt (26 entries are required); planted faults: a ledger copy with one changed byte is refused, a LEDGER-SHAS.txt without the tools/measure-delta.mjs line is refused (expected 26), a 26-line file in which the PLAN.md, API-DELTA.md, measure-delta or COVERAGE line is replaced by a duplicate is refused with its own message, a hashed ../outside.md line in place of the COVERAGE line is refused, a 27-line file (a listed 23rd ledger) is refused, a junk line is refused, a path listed twice is refused, a ledger on disk that is not listed is refused, a listed ledger missing from disk is refused, a PLAN.md shrunk below 100 bytes is refused, a hashed tasks/../GATES.md line in place of a deleted ledger is refused, and a deleted ledger replaced by a hashed T99 ledger is refused by the PLAN dispatch-table check, and a PLAN.md without its dispatch markers is refused (16 cases); the mutation sweep removes each of the 13 marked conditions of the check in a temp copy and every mutant must make the control fail (its own control: a no-op marker is MISSED, zero markers, a wrong --expect, a failing unmutated control and a hanging mutant all fail)
  CHECK: node tools/infra/check-port-docs.mjs && node tools/infra/check-port-docs.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-port-docs.mjs --expect 13 && node tools/infra/mutation-sweep.mjs --control
  EXPECT: /PORT DOCS OK 26 files[\s\S]*CONTROL OK check-port-docs 16\/16[\s\S]*MUTATION SWEEP OK 13\/13 mutants caught[\s\S]*CONTROL OK mutation-sweep 6\/6/
  EVIDENCE: pending

- [ ] G17: server-boot exists and can fail: its log check passes a canned clean Forge boot log and a canned NeoForge-style 47.1 boot log (`--neoforge 47.1`), and refuses a log with one client class loaded, a log that never reaches `Done` and a log that is not a NeoForge 47.1 server under `--neoforge 47.1`; the EULA rule has planted faults too: with MINECRAFT_EULA unset the eula writer refuses and no eula.txt appears in a temp server folder, the working directory or the repo root, with it set to true the file is written into that folder only; SEAM_CLAIMS_DIR moves the TEST SERVER claim folder; a boot log with a planted home path is masked before it is saved (the saved file has 0 hits) and saving is refused when a hit is left; the real boot (T18) needs the TEST SERVER claim and MINECRAFT_EULA=true set by the owner, and T1 runs no server
  CHECK: node tools/infra/server-boot.mjs --control
  EXPECT: CONTROL OK server-boot 9/9
  EVIDENCE: pending

- [ ] G18: ci-status exists and can fail: on canned GitHub API answers a green run with a GameTest step passes, and a failed check run, a commit with no check runs (never pushed), a commit whose every check is skipped (no success) and a green run without a GameTest step (`--require-gametests`) are each refused
  CHECK: node tools/infra/ci-status.mjs --control
  EXPECT: CONTROL OK ci-status 4/4
  EVIDENCE: pending

- [ ] G19: check-client-smoke exists and can fail: it reads build/logs/<task>-runClient.log under the contract (`[bibliocraft-smoke] placed block <id>`, `opened screen <id>`, `world saved`, `world reloaded`, `DONE blocks=N screens=M`), compares the placed block ids with the block list (the file names in forge/src/main/generated/assets/bibliocraft/blockstates/), the opened menu screens with the menu types registered in BCMenus.java and the opened non-menu screens (named by simple class name) with the client/screen classes declared `extends Screen`, and on canned logs passes the clean one and refuses a missing model, an exception, a DONE count that disagrees with the lines, a missing DONE line, a missing world reload, one registered block id missing (counts consistent), a menu type never opened and a non-menu screen never opened; the three expected-list readers (blockstate files, BCMenus.java, client/screen classes declared `extends Screen`) are run on a canned tree with a known count (an abstract screen class and a container screen are not counted), and `--counts` on the real tree prints the three counts
  CHECK: node tools/infra/check-client-smoke.mjs --counts && node tools/infra/check-client-smoke.mjs --control
  EXPECT: /EXPECTED 947 blocks, 11 menus, 9 non-menu screens[\s\S]*CONTROL OK check-client-smoke 9\/9/
  EVIDENCE: pending

- [ ] G20: check-jar exists and can fail: on canned jar trees it passes a good one and refuses each of: LICENSE_<mod name> removed, a class that calls a Mojang-named member of a net.minecraft class directly or through the mod's own subclass (read from the class-file constant pool; the tsrg lookup keys on owner, name and descriptor and resolves inherited members through the class chain), a local user path inside an entry, a wrong modId and a wrong displayName; DyeColor.values(), a name that collides across owners and a field the mod class declares itself (ToggleableSlot.container shadowing Slot.container) pass, while a method the mod class overrides is still refused while a private one and a static one pass; `--sums` passes a matching SHA256SUMS and refuses a changed file; a jar made with the JDK jar tool round-trips and the zip reader reads it
  CHECK: node tools/infra/check-jar.mjs --control
  EXPECT: CONTROL OK check-jar 17/17
  EVIDENCE: pending

- [ ] G21: port/timelog/T1.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T1
  EXPECT: TIMELOG OK T1
  EVIDENCE: pending

- [ ] G22: an Opus advisor reviewed this task's final diff and gate output: port/notes/T1/review.md names the reviewed commit (still HEAD for the owned paths), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); NOT CLEAN and LOW-ONLY refuse "No findings.", LOW-ONLY refuses Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T1 --owns-from port/tasks/T1-bootstrap/GATES.md
  EXPECT: REVIEW OK T1
  EVIDENCE: pending

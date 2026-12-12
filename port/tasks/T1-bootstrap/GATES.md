# Gates: T1 Port repo, toolchain and infrastructure scripts

OWNS: **, port/tasks/T1-bootstrap/**, port/timelog/T1.md, port/notes/T1/**

Scope: Create the port repository from upstream history at 52b2346, move upstream `src/` to `forge/src/` unchanged, add the MultiLoader-Template 1.20.1 build (ModDevGradle legacyforge 2.0.x, Forge 47.4.x, Parchment 1.20.1 2023.09.03, Java 17, Seam Kit 0.1.0+1.20.1 from `libs/`), every dependency the later tasks need (JEI 15.75.0.244 API compile-only and runtime in dev, Buzzier Bees 6.0.x and Blueprint 7.1.x for dev runs and the datagen classpath), the run configurations client, server, data and gameTestServer (with the test source set), a hook in forge/build.gradle that applies `forge/modpack.gradle` only when the Gradle property `-Pbibliocraft.modpack` is set (T19 owns that one file; without the property it is never read), and the build prints `modpack hook: on` or `modpack hook: off` at configuration so every log shows the state, `mods.toml`, the SRG-named access transformer (upstream's 8 lines plus the port's own line opening `DispenserBlock.DISPENSER_REGISTRY` for T11, coordinator ruling M4), CI, the infrastructure scripts under `tools/` (`run-gradle.mjs` reads the claim folder from `SEAM_CLAIMS_DIR`, default `../../../coordination`, so worktrees work, and forwards `-Dbibliocraft.*` properties to the game JVM of run tasks), and move this plan and the frozen `tests/COVERAGE.md` into `port/`. T1 is the only task that owns the build files; a later change to them is a request to the coordinator. Stage B, wave 0. Needs: Owner answers (2026-12-11, "All Recommended"): Q1 mod id `bibliocraft`, Q2 name "Bibliocraft Legacy" marked "Unofficial 1.20.1 port", Q3 public repo `livingtable-ctrl/bibliocraft-legacy-1.20.1`, Q4 new repo (not a fork) with upstream history to 52b2346, Q5 version `1.20.1-1.6.6-port.1`, Q9 downloads; still needed: the owner's own yes in T1's chat to create the repo (R4). Model Sonnet / medium (R1), tier judgment, 3.25 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T1-bootstrap/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [x] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T1-bootstrap/GATES.md
  EXPECT: LINT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=dfa323a93a62fc790e85c6aed9e421a8744f384b42362332802bea1e38c5a21c; exit=0; EXPECT=matched; output-sha256=48630b7361dd44ee870917b12c3d19b9d7bdea738aaca16bb04d4cab83b772d2; output-bytes=8; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G1: the repository is built on upstream history: 52b2346a13ca9406a0ff3c24c07dfd6e4414d159 is an ancestor of HEAD
  CHECK: git merge-base --is-ancestor 52b2346a13ca9406a0ff3c24c07dfd6e4414d159 HEAD && echo UPSTREAM BASE OK
  EXPECT: UPSTREAM BASE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=8ae2d802636f57dfa1dfe60834f1d79f27f3e0f07877ea9e903f92ac4f35d167; exit=0; EXPECT=matched; output-sha256=bae0ca03ae07261d7a45a9799cf61b142ede7513bcfb9da7b3083487f3c32224; output-bytes=18; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G2: every upstream file of 52b2346 `src/**` is present under `forge/src/**` with the identical blob, apart from the files the toolchain must replace (listed in port/notes/T1/replaced.md with a reason each)
  CHECK: node tools/infra/check-move.mjs
  EXPECT: MOVE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=fafad4d54828994dacf59a38e34455a8a5ea458cf6304573774c3a0e4598d326; exit=0; EXPECT=matched; output-sha256=6628a9b95337ddd1ef11a3551c1acd036b4c413b0a699fa7d91445908f672749; output-bytes=100; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G3: planted fault: check-move fails on a temp copy with one byte changed and on one with a file deleted, and passes on a clean copy
  CHECK: node tools/infra/check-move.mjs --control
  EXPECT: CONTROL OK 2/2
  EVIDENCE: automatic-evidence=v1; definition-sha256=51deeeb42a77a69505910892fe7f16626f038f555d205fb2c97f86144554978e; exit=0; EXPECT=matched; output-sha256=de755f70bf0bc37b37485cf780a80b303272ee0d0614c633bed47ab8311cf671; output-bytes=119; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G4: Gradle resolves Minecraft 1.20.1, Forge 47.4.x (>= 47.4.0), Parchment 1.20.1-2023.09.03, the three Seam Kit 0.1.0+1.20.1 jars, JEI 15.75.0.244 (API and runtime), Buzzier Bees 6.0.x and Blueprint 7.1.x with a Java 17 toolchain, and the runClient, runServer, runData and runGameTestServer tasks exist (read from the resolved dependency report and the task list, not from the build files); planted faults: a canned report missing Forge 47.4 and one with Java 21 are refused
  CHECK: node tools/infra/check-toolchain.mjs --task T1 && node tools/infra/check-toolchain.mjs --control
  EXPECT: /TOOLCHAIN OK[\s\S]*CONTROL OK check-toolchain 2\/2/
  EVIDENCE: automatic-evidence=v1; definition-sha256=52e8cb7257c5bb59350d922749b44eeea54f7b5ebae15e951ac9a847e11afc8b; exit=0; EXPECT=matched; output-sha256=216adf7b0c6d5d7c2798ff24c7ff5532b1ddcde5f3801a3e0d9c373efc4a8fe5; output-bytes=390; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G5: the three Seam Kit jars in libs/ have the sha256 of the assets of the GitHub release v0.1.0+1.20.1 (digests fetched from the release API at check time); planted fault: a jar with one byte changed is refused
  CHECK: node tools/infra/check-libs.mjs && node tools/infra/check-libs.mjs --control
  EXPECT: /LIBS OK 3 jars[\s\S]*CONTROL OK check-libs/
  EVIDENCE: automatic-evidence=v1; definition-sha256=339cc8e1f04dc7926856c61500b7614afa191400694c279af1be8175ff72d5b1; exit=0; EXPECT=matched; output-sha256=2d31b2245f2504427b05f78ce112a104fc3887dba20390a311c35e62c455b484; output-bytes=140; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G6: mods.toml declares modId `bibliocraft` (Q1), displayName "Bibliocraft Legacy" with "Unofficial 1.20.1 port" in the description (Q2), version `1.20.1-1.6.6-port.1` (Q5), license MIT, upstream credits and authors, an issueTrackerURL and displayURL pointing at https://github.com/livingtable-ctrl/bibliocraft-legacy-1.20.1 (Q3, never upstream's); README.md says the port is unofficial, credits upstream and Nuchaz, and states that book, clipboard and catalog contents do not carry into the official 1.21.1 mod (Q7); Forge [47.4,), Minecraft [1.20.1,1.20.2), and seamkit [0.1,0.2) mandatory on BOTH sides; jarJar uses the same range; planted faults: an upstream issue-tracker link, a wrong mod id, a version without the port suffix and a wrong seamkit range are refused
  CHECK: node tools/infra/check-metadata.mjs && node tools/infra/check-metadata.mjs --control
  EXPECT: /METADATA OK[\s\S]*CONTROL OK check-metadata 4\/4/
  EVIDENCE: automatic-evidence=v1; definition-sha256=b2534d4665a14a805fd14f72877353ba1ad976c31481f66d429fe9361fb82af2; exit=0; EXPECT=matched; output-sha256=d18dde834ff15bddec21da55554189dffe70992271b5c02ccd5e7d9b6ed38bb8; output-bytes=282; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G7: the access transformer holds upstream's 8 entries plus the port's `DispenserBlock.DISPENSER_REGISTRY` line, each class plus SRG member name, and each SRG name resolves in the Forge 47 mappings the build downloaded; planted fault: a Mojang-named member line is refused
  CHECK: node tools/infra/check-at.mjs --task T1 && node tools/infra/check-at.mjs --control
  EXPECT: /AT OK 9 entries[\s\S]*CONTROL OK check-at/
  EVIDENCE: automatic-evidence=v1; definition-sha256=4cc5571f2143546f73e6b48afaee2a1616cc5ed5dfe8a2a40bbadff1ca13d048; exit=0; EXPECT=matched; output-sha256=76cd11a4c1cb3055ebeaa904db812510e3d20e9032455bcf72d0ef0f23136c50; output-bytes=237; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G8: the modpack hook is off by default and isolated: (1) a default build, run with nothing stripped or overridden, prints `modpack hook: off`; the checker requires `bibliocraft.modpack` to be ABSENT from every gradle.properties the build reads and from the environment (`ORG_GRADLE_PROJECT_bibliocraft.modpack`), and fails if it finds it, rather than removing it; (2) with a sample forge/modpack.gradle present, the built jar sha256, the resolved `runtimeClasspath` and the classpath of each non-modpack run configuration (client, server, data, gameTestServer) are identical with and without `-Pbibliocraft.modpack`; planted faults: `bibliocraft.modpack=true` in gradle.properties must fail part 1, and a sample modpack.gradle that adds an `implementation` dependency must fail part 2 through the classpath comparison (the jar bytes do not change, so the jar sha alone cannot catch it); a sample that adds to a run's `additionalRuntimeClasspath` must fail part 2 the same way; any other task (T18) runs the same check on the full compiled tree under its own claim, so its control runs Gradle as that task with nothing excluded and asserts the jar holds .class files; the dev jar and the reobfuscated release jar are both hashed, and `--task T1` builds the resources-only jar
  CHECK: node tools/infra/check-modpack-isolation.mjs --task T1 && node tools/infra/check-modpack-isolation.mjs --task T1 --control
  EXPECT: /modpack hook: off[\s\S]*MODPACK HOOK ISOLATED jar, runtimeClasspath, 4 run classpaths[\s\S]*CONTROL OK check-modpack-isolation 4\/4/
  EVIDENCE: automatic-evidence=v1; definition-sha256=8aa7413acfa051416a5d8390fa3467d6d903c5b80dd5efae7bedd5cdbf34be95; exit=0; EXPECT=matched; output-sha256=de0d694685168bef15b047c5c612364e39418cedcd9cb790864a0fafb9c465d2; output-bytes=839; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G9: the release-build helpers exist and can fail: run-gradle writes its full output to `build/logs/<task>-<gradle task name>.log` (so `--task T20 :forge:build` writes build/logs/T20-build.log), and `--clear-modpack-env` removes only `ORG_GRADLE_PROJECT_bibliocraft.modpack` from the Gradle process environment and touches no file; `check-modpack-isolation.mjs --log-says-off <log>` prints MODPACK HOOK OFF only when the log has `modpack hook: off` and no `modpack hook: on`; planted faults (with a stub Gradle that echoes its environment): the variable reaches the stub without the flag and not with it, the log file appears at that path, and canned logs saying `on` or missing the line both fail
  CHECK: node tools/run-gradle.mjs --control-release && node tools/infra/check-modpack-isolation.mjs --control-log
  EXPECT: /CONTROL OK run-gradle release 3\/3[\s\S]*CONTROL OK log-says-off 2\/2/
  EVIDENCE: automatic-evidence=v1; definition-sha256=dfb7f4a1fb65cfa772d6b2dbed0d72cb05192180614c636aae46fecba4062137; exit=0; EXPECT=matched; output-sha256=2f3aef882853d9feede6f68969545588bf4654ce5b7894c7dabf17e958e5df2d; output-bytes=348; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G10: run-gradle refuses to start when the Gradle claim names another chat, when free RAM is below the RAM-rule threshold, and when the claim file is unreadable; it starts when its own chat holds the claim (planted faults in a temp claims folder)
  CHECK: node tools/run-gradle.mjs --control
  EXPECT: CONTROL OK run-gradle 4/4
  EVIDENCE: automatic-evidence=v1; definition-sha256=13827e4edf2770ba4de5bcf7c559848f6bdda6ae69159009b0a38959d1e71670; exit=0; EXPECT=matched; output-sha256=815edf22ac37326788051871090a7dc237685b9319253796431d91835c76092d; output-bytes=234; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G11: check-review refuses a review note with no verdict, one naming a commit that is no longer HEAD for the owned paths, and one with an unfixed finding (planted in temp notes)
  CHECK: node tools/infra/check-review.mjs --control
  EXPECT: CONTROL OK check-review 3/3
  EVIDENCE: automatic-evidence=v1; definition-sha256=b5fba0c71a19590acbcaacece1168d53e3b278cb2c2587945c3ba6e2b4843515; exit=0; EXPECT=matched; output-sha256=aa9adc1c161217e64c4d832852626c5fa701b238f3ca7cd91f2fdb08f549256e; output-bytes=393; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G12: owned-errors counts javac errors only inside the given OWNS globs: on a canned javac log it reports the planted owned error and ignores the planted foreign one, and refuses a log in which compileJava did not run
  CHECK: node tools/owned-errors.mjs --control
  EXPECT: CONTROL OK owned-errors 3/3
  EVIDENCE: automatic-evidence=v1; definition-sha256=781171e6178b2dd2b7d0c020abe9d85e5098f9c974f90e1b1ab7a9a7ef199a1e; exit=0; EXPECT=matched; output-sha256=8a0477546193c0bd993d680ca1a19146e55a5ac2f78fdeb5dad20891d9dc9f97; output-bytes=169; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G13: no tracked file holds the owner's Windows username or a local user path (the username comes from the environment, never from a file), and the scanner catches each planted form
  CHECK: node tools/infra/redact-evidence.mjs && node tools/infra/scan-paths.mjs && node tools/infra/scan-paths.mjs --control
  EXPECT: /PATH SCAN OK[\s\S]*CONTROL OK scan-paths/
  EVIDENCE: automatic-evidence=v1; definition-sha256=42bbe5178b9742d9b71aaf67c3e861ac4c19a34e164d83405ce276cb65dfc0b6; exit=0; EXPECT=matched; output-sha256=e76ff9f5a375b3405044e99d81930e62312530d0a842e9f1a1fb231588a6d290; output-bytes=351; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G14: no ledger evidence line holds an absolute working directory: the unlazy checker writes `cwd=<absolute path>` into every evidence line, and redact-evidence replaces it with `cwd=<project root>` after each run (R16 ruling); planted unredacted cwd fields are caught, and a username planted in a non-cwd field (shell=, path=) is neither masked by redaction nor passes the check, because `--check` scans every field of every evidence line with the needles scan-paths uses
  CHECK: node tools/infra/redact-evidence.mjs && node tools/infra/redact-evidence.mjs --check && node tools/infra/redact-evidence.mjs --control
  EXPECT: /REDACTION OK[\s\S]*CONTROL OK redact-evidence 3\/3/
  EVIDENCE: automatic-evidence=v1; definition-sha256=23f528871a8ccfbf5a175bcfb2a5d1a65b9c467ac9cab435b5089f324a91d411; exit=0; EXPECT=matched; output-sha256=8c558ba1ef5fd60fe5e13919d17cfebc2a510b0be9701962e8dbec581c84a3b3; output-bytes=434; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G15: the CI workflow builds with Java 17 on every push, runs runGameTestServer and checks its result, and runs the Node checks (silent-override lint, residue, path scan); planted faults: a workflow on Java 21 and one without the GameTest step are refused
  CHECK: node tools/infra/check-ci.mjs && node tools/infra/check-ci.mjs --control
  EXPECT: /CI CONFIG OK[\s\S]*CONTROL OK check-ci 2\/2/
  EVIDENCE: automatic-evidence=v1; definition-sha256=1686a867e5be993c04f2a7645ccac5ad0a427cc97c67e4c3aa6e61a1510c5103; exit=0; EXPECT=matched; output-sha256=32ccae466b33e4f6360f8d0b19295ca30b04324d540e54f9cd38af2a990895d8; output-bytes=201; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G16: port/ holds this plan: PLAN.md, API-DELTA.md, tools/measure-delta.mjs, tests/COVERAGE.md and every task ledger byte-identical to the coordinator-accepted copies listed with their sha256 in port/LEDGER-SHAS.txt (26 entries are required); planted faults: a ledger copy with one changed byte is refused, a LEDGER-SHAS.txt without the tools/measure-delta.mjs line is refused (expected 26), a 26-line file in which the PLAN.md, API-DELTA.md, measure-delta or COVERAGE line is replaced by a duplicate is refused with its own message, a hashed ../outside.md line in place of the COVERAGE line is refused, a 27-line file (a listed 23rd ledger) is refused, a junk line is refused, a path listed twice is refused, a ledger on disk that is not listed is refused, a listed ledger missing from disk is refused, a PLAN.md shrunk below 100 bytes is refused, a hashed tasks/../GATES.md line in place of a deleted ledger is refused, and a deleted ledger replaced by a hashed T99 ledger is refused by the PLAN dispatch-table check, and a PLAN.md without its dispatch markers is refused (16 cases); the mutation sweep removes each of the 13 marked conditions of the check in a temp copy and every mutant must make the control fail (its own control: a no-op marker is MISSED, zero markers, a wrong --expect, a failing unmutated control and a hanging mutant all fail)
  CHECK: node tools/infra/check-port-docs.mjs && node tools/infra/check-port-docs.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-port-docs.mjs --expect 13 && node tools/infra/mutation-sweep.mjs --control
  EXPECT: /PORT DOCS OK 26 files[\s\S]*CONTROL OK check-port-docs 16\/16[\s\S]*MUTATION SWEEP OK 13\/13 mutants caught[\s\S]*CONTROL OK mutation-sweep 6\/6/
  EVIDENCE: automatic-evidence=v1; definition-sha256=73626a86e2c1a97db46b7d9745d3a5daddc468e7f9f14023b8cf9c60713fcc01; exit=0; EXPECT=matched; output-sha256=0744bf6404abccdd7a2bed5371abdaad4b86f20885713d4294fab88ae8917b34; output-bytes=3341; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G17: server-boot exists and can fail: its log check passes a canned clean Forge boot log and a canned NeoForge-style 47.1 boot log (`--neoforge 47.1`), and refuses a log with one client class loaded, a log that never reaches `Done` and a log that is not a NeoForge 47.1 server under `--neoforge 47.1`; the EULA rule has planted faults too: with MINECRAFT_EULA unset the eula writer refuses and no eula.txt appears in a temp server folder, the working directory or the repo root, with it set to true the file is written into that folder only; SEAM_CLAIMS_DIR moves the TEST SERVER claim folder; a boot log with a planted home path is masked before it is saved (the saved file has 0 hits) and saving is refused when a hit is left; the real boot (T18) needs the TEST SERVER claim and MINECRAFT_EULA=true set by the owner, and T1 runs no server
  CHECK: node tools/infra/server-boot.mjs --control
  EXPECT: CONTROL OK server-boot 9/9
  EVIDENCE: automatic-evidence=v1; definition-sha256=4b950012865bffc2e0e91dc8e029ab948479c5942ad1e6dca112f461ea4c8539; exit=0; EXPECT=matched; output-sha256=7d38709581e478cc42ab804f94d6937c966478262ccf9bdd3941174adbc8f183; output-bytes=905; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G18: ci-status exists and can fail: on canned GitHub API answers a green run with a GameTest step passes, and a failed check run, a commit with no check runs (never pushed), a commit whose every check is skipped (no success) and a green run without a GameTest step (`--require-gametests`) are each refused
  CHECK: node tools/infra/ci-status.mjs --control
  EXPECT: CONTROL OK ci-status 4/4
  EVIDENCE: automatic-evidence=v1; definition-sha256=6247ca9fa2934d14f70d5976398521b791b764823bde30d583d10aa5135a3b2b; exit=0; EXPECT=matched; output-sha256=1d5963ddfd6ed5480f78726496629c3afa21693f9ef0aace3c44ec0b446e2dcd; output-bytes=261; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G19: check-client-smoke exists and can fail: it reads build/logs/<task>-runClient.log under the contract (`[bibliocraft-smoke] placed block <id>`, `opened screen <id>`, `world saved`, `world reloaded`, `DONE blocks=N screens=M`), compares the placed block ids with the block list (the file names in forge/src/main/generated/assets/bibliocraft/blockstates/), the opened menu screens with the menu types registered in BCMenus.java and the opened non-menu screens (named by simple class name) with the client/screen classes declared `extends Screen`, and on canned logs passes the clean one and refuses a missing model, an exception, a DONE count that disagrees with the lines, a missing DONE line, a missing world reload, one registered block id missing (counts consistent), a menu type never opened and a non-menu screen never opened; the three expected-list readers (blockstate files, BCMenus.java, client/screen classes declared `extends Screen`) are run on a canned tree with a known count (an abstract screen class and a container screen are not counted), and `--counts` on the real tree prints the three counts
  CHECK: node tools/infra/check-client-smoke.mjs --counts && node tools/infra/check-client-smoke.mjs --control
  EXPECT: /EXPECTED 947 blocks, 11 menus, 9 non-menu screens[\s\S]*CONTROL OK check-client-smoke 9\/9/
  EVIDENCE: automatic-evidence=v1; definition-sha256=d1de40474382ad46293bd7f948353ce9af989af0e2cf9578e523bcaf1ed32618; exit=0; EXPECT=matched; output-sha256=14991377e9c049d0e845ddc9e540a6a5c382a2c23fa7702a37bd9f2527baa249; output-bytes=724; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G20: check-jar exists and can fail: on canned jar trees it passes a good one and refuses each of: LICENSE_<mod name> removed, a class that calls a Mojang-named member of a net.minecraft class directly or through the mod's own subclass (read from the class-file constant pool; the tsrg lookup keys on owner, name and descriptor and resolves inherited members through the class chain), a local user path inside an entry, a wrong modId and a wrong displayName; DyeColor.values(), a name that collides across owners and a field the mod class declares itself (ToggleableSlot.container shadowing Slot.container) pass, while a method the mod class overrides is still refused while a private one and a static one pass; `--sums` passes a matching SHA256SUMS and refuses a changed file; a jar made with the JDK jar tool round-trips and the zip reader reads it
  CHECK: node tools/infra/check-jar.mjs --control
  EXPECT: CONTROL OK check-jar 17/17
  EVIDENCE: automatic-evidence=v1; definition-sha256=aef2ad3f963a6174003e372679dca0dc1e0582350e03c1e32b236bb574702dc0; exit=0; EXPECT=matched; output-sha256=3208ee63bd920523240289b93f52d53a887520584b34748d4918d8df19854109; output-bytes=1231; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [ ] G21: port/timelog/T1.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T1
  EXPECT: TIMELOG OK T1
  EVIDENCE: pending

- [ ] G22: an Opus advisor reviewed this task's final diff and gate output: port/notes/T1/review.md names the reviewed commit (still HEAD for the owned paths), quotes the verdict, and every finding has a fix commit or an accepted ruling
  CHECK: node tools/infra/check-review.mjs --task T1 --owns-from port/tasks/T1-bootstrap/GATES.md
  EXPECT: REVIEW OK T1
  EVIDENCE: pending

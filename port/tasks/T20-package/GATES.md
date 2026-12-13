# Gates: T20 Stage D: package the release jar

OWNS: port/release/**, CHANGELOG.md, gradle.properties, port/tasks/T20-package/**, port/timelog/T20.md, port/notes/T20/**

Scope: Build the reobfuscated jar (not `build/devlibs`), check its contents, write release notes and SHA256SUMS. Tagging, a GitHub release or any upload happens only after the owner's own yes (R4). Stage D, wave 9. Needs: T19 approved. Model Sonnet / medium (R1), tier mechanical, 0.5 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T20-package/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T20-package/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the release build ran with the modpack hook off (its log says `modpack hook: off`), and the release jar is reobfuscated (SRG names), embeds seamkit-forge through jarJar with [0.1,0.2), contains LICENSE with the upstream copyright, the credits, mods.toml with the owner's id, name and version, no test or dev classes, and no username or local path
  CHECK: node tools/run-gradle.mjs --task T20 --clear-modpack-env :forge:build && node tools/infra/check-modpack-isolation.mjs --log-says-off build/logs/T20-build.log && node tools/infra/check-jar.mjs --release
  EXPECT: /MODPACK HOOK OFF[\s\S]*JAR OK/
  EVIDENCE: pending

- [ ] G2: planted faults: check-jar passes a good jar and fails on temp jars with the LICENSE removed, a class that calls a Mojang-named member, a planted local path, a wrong modId and a wrong displayName; the tsrg lookup matches on owner, name and descriptor, so DyeColor.values() and a name that collides across owners pass; a Mojang-named call through the mod's own subclass is refused; a field the mod class declares itself passes while the same reference with no declaring class is refused; a method the mod class overrides is refused while a private one and a static one pass; --sums passes a matching file and refuses a changed one; a jar built with the JDK jar tool round-trips and the zip reader reads it
  CHECK: node tools/infra/check-jar.mjs --control
  EXPECT: CONTROL OK check-jar 17/17
  EVIDENCE: pending

- [ ] G3: port/release/SHA256SUMS matches the built jar
  CHECK: node tools/infra/check-jar.mjs --sums port/release/SHA256SUMS
  EXPECT: SUMS OK
  EVIDENCE: pending

- [ ] G4: port/timelog/T20.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T20
  EXPECT: TIMELOG OK T20
  EVIDENCE: pending

- [ ] G5: an Opus advisor reviewed this task's final diff and gate output: port/notes/T20/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T20 --owns-from port/tasks/T20-package/GATES.md
  EXPECT: REVIEW OK T20
  EVIDENCE: pending

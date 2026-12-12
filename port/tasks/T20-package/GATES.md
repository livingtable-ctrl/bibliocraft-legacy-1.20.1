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

- [ ] G2: planted faults: check-jar fails on temp jars with LICENSE removed, a Mojang-named class, and a planted local path
  CHECK: node tools/infra/check-jar.mjs --control
  EXPECT: CONTROL OK 3/3
  EVIDENCE: pending

- [ ] G3: port/release/SHA256SUMS matches the built jar
  CHECK: node tools/infra/check-jar.mjs --sums port/release/SHA256SUMS
  EXPECT: SUMS OK
  EVIDENCE: pending

- [ ] G4: port/timelog/T20.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T20
  EXPECT: TIMELOG OK T20
  EVIDENCE: pending

- [ ] G5: an Opus advisor reviewed this task's final diff and gate output: port/notes/T20/review.md names the reviewed commit (still HEAD for the owned paths), quotes the verdict, and every finding has a fix commit or an accepted ruling
  CHECK: node tools/infra/check-review.mjs --task T20 --owns-from port/tasks/T20-package/GATES.md
  EXPECT: REVIEW OK T20
  EVIDENCE: pending

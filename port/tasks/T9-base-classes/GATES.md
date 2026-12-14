# Gates: T9 Shared base classes (util)

OWNS: forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/BCUtil.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/CodecUtil.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/FormattedLine.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/ShapeUtil.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/StringRepresentableEnum.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/Translations.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/block/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/slot/**, tools/port-helper/capabilities/**, port/tasks/T9-base-classes/**, port/timelog/T9.md, port/notes/T9/**

Scope: BCBlockEntity (save/load without the provider, `getCapability` + cached `LazyOptional` + `invalidateCaps()` for the item handler), BCItemHandler (`serializeNBT()`), the interaction base classes (useItemOn/useWithoutItem -> use), menus opened with `NetworkHooks.openScreen`, `ENTITY_AUTOMATION` lookups in BCUtil, DFU 6 in CodecUtil, Java 17 replacements. Stage B, wave 3. Needs: T7. Model Sonnet / medium (R1), tier judgment, 1.25 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T9-base-classes/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T9-base-classes/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the files this task owns compile against Forge 47.4 + Seam Kit 0.1 with Java 17: javac reports 0 errors in them in every source set (main, api, data and test, compiled in one run in which each of the four compile tasks really ran; errors elsewhere are other tasks' and are not counted)
  CHECK: node tools/run-gradle.mjs --task T9 --quiet --allow-fail :forge:compileJava :forge:compileApiJava :forge:compileDataJava :forge:compileTestJava && node tools/owned-errors.mjs --task T9 --all-source-sets --owns-from port/tasks/T9-base-classes/GATES.md
  EXPECT: OWNED ERRORS 0
  EVIDENCE: pending

- [ ] G2: no 1.21-only API is left in the owned files (the residue list is every pattern row of port/API-DELTA.md that has a 1.20.1 replacement)
  CHECK: node tools/port-helper/lint/residue.mjs --owns-from port/tasks/T9-base-classes/GATES.md
  EXPECT: RESIDUE OK
  EVIDENCE: pending

- [ ] G3: no owned method keeps a 1.21 override signature that 1.20.1 would silently never call (load/save with a provider, useItemOn, useWithoutItem, appendHoverText with a context, implicit components, getCloneItemStack with LevelReader, ...)
  CHECK: node tools/port-helper/lint/silent-override.mjs --owns-from port/tasks/T9-base-classes/GATES.md
  EXPECT: SILENT-OVERRIDE OK
  EVIDENCE: pending

- [ ] G4: every owned block entity, entity and saved-data class reads and writes exactly the NBT keys its 1.21.1 original (52b2346) does, so worlds and block-entity data keep 1.21.1's save format
  CHECK: node tools/port-helper/compare/nbt-keys.mjs --owns-from port/tasks/T9-base-classes/GATES.md
  EXPECT: NBT KEYS OK
  EVIDENCE: pending

- [ ] G5: every owned Codec, MapCodec and StreamCodec definition is the 1.21.1 original line for line, apart from lines marked `API-DIFF <ref>`, where the ref is a port/API-DELTA.md row id (`AD-...`) or a seamkit/NOTES/api-differences.md section heading plus API name (that file has no row ids) (same save and wire format)
  CHECK: node tools/port-helper/compare/codecs.mjs --owns-from port/tasks/T9-base-classes/GATES.md
  EXPECT: CODECS OK
  EVIDENCE: pending

- [ ] G6: each owned 1.21.1 useItemOn / useWithoutItem pair is merged into one 1.20.1 Block#use, and port/notes/T9/interactions.md has one row per upstream branch (item check, sneak, off-hand, pass-to-default) naming the 1.20.1 branch that keeps it
  CHECK: node tools/port-helper/compare/interactions.mjs --owns-from port/tasks/T9-base-classes/GATES.md --table port/notes/T9/interactions.md
  EXPECT: INTERACTIONS OK
  EVIDENCE: pending

- [ ] G7: planted fault: the silent-override lint catches an un-annotated `loadAdditional(CompoundTag, HolderLookup.Provider)` planted in a temp copy of BCBlockEntity
  CHECK: node tools/port-helper/lint/silent-override.mjs --plant forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/block/BCBlockEntity.java
  EXPECT: PLANTED CAUGHT
  EVIDENCE: pending

- [x] G8: the capability rulings hold in the source (R5-26: BCUtil.tryInsert reaches an entity item handler only through `ContainerEntity`, so an insert aimed at a zombie does nothing, and names no 1.21 capability; R5-27: BCBlockEntity declares a protected `exposesItemCapability()` that returns true by default, `getCapability(ITEM_HANDLER, side)` honours it, and the only other class that may declare it is PrintingTableBlockEntity, where it returns false; no getCapability outside BCBlockEntity hands out ITEM_HANDLER, while the printing table's own getCapability for FLUID_HANDLER with super for the rest passes); a static source check, the live zombie insert is T17s; planted faults: the ContainerEntity guard removed, the guard placed after the lookup, no lookup, a 1.21 capability name in tryInsert, a foreign ContainerEntity import, the hook declaration missing, the default flipped to false, getCapability ignoring the hook, no getCapability, a printing-table override that returns true, an override in another class, a printing-table getCapability that hands out ITEM_HANDLER, and, as a passing case, the legitimate FLUID_HANDLER one (14 cases); the mutation sweep removes each of the 10 marked conditions of the check in a temp copy and every mutant must make the control fail
  CHECK: node tools/port-helper/capabilities/check.mjs && node tools/port-helper/capabilities/check.mjs --control && node tools/infra/mutation-sweep.mjs tools/port-helper/capabilities/check.mjs --expect 10
  EXPECT: /CAPABILITIES OK[\s\S]*CONTROL OK 14\/14 cases \(planted faults caught, clean sources pass\)[\s\S]*MUTATION SWEEP OK 10\/10 mutants caught/
  EVIDENCE: automatic-evidence=v1; definition-sha256=4d7546a23bd97d558829e567f098848777fdf641a15e05ed4767eecca9e6406a; exit=0; EXPECT=matched; output-sha256=fc37fa41249fe50f56420806bd45fc8926615fd873c638e343244829e0c1a803; output-bytes=829; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [ ] G9: port/timelog/T9.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T9
  EXPECT: TIMELOG OK T9
  EVIDENCE: pending

- [ ] G10: an Opus advisor reviewed this task's final diff and gate output: port/notes/T9/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T9 --owns-from port/tasks/T9-base-classes/GATES.md
  EXPECT: REVIEW OK T9
  EVIDENCE: pending

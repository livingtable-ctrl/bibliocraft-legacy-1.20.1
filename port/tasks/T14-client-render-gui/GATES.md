# Gates: T14 Client: renderers, models, screens, widgets

OWNS: forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/ber/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/model/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/screen/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/widget/**, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/BCClientEventHandler.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/BibliocraftClient.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/ClipboardReadOnlyRenderer.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/EmptyEntityRenderer.java, forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/util/ClientUtil.java, forge/src/main/resources/assets/bibliocraft/textures/gui/**, port/tasks/T14-client-render-gui/**, port/timelog/T14.md, port/notes/T14/**

Scope: VertexConsumer chains (`vertex().color().uv().overlayCoords().uv2().normal().endVertex()`), the 14 GUI sprites moved to standalone textures and drawn with `blit`, `renderBackground(GuiGraphics)`, 3-argument `mouseScrolled`, the `bibliocraft:table` and `bibliocraft:bookcase` geometry loaders and `ModelData` on Forge 47 (`net.minecraftforge.client.model.*`), `ModelEvent.RegisterAdditional` with `ResourceLocation`, frame timing, menu screens registered in client setup, and the config screen per Q6. Stage B, wave 4. Needs: T8, T9; Q6 answered: write the small Forge config screen (`ConfigScreenHandler.ConfigScreenFactory`) for the 4 options, +0.5 pd costed here. Model Sonnet / medium (R1), tier judgment, 3.5 pd, claims: gradle. Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T14-client-render-gui/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T14-client-render-gui/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: the files this task owns compile against Forge 47.4 + Seam Kit 0.1 with Java 17: javac reports 0 errors in them in every source set (main, api, data and test, compiled in one run in which each of the four compile tasks really ran; errors elsewhere are other tasks' and are not counted)
  CHECK: node tools/run-gradle.mjs --task T14 --quiet --peak-mb 3277 --allow-fail :forge:compileJava :forge:compileApiJava :forge:compileDataJava :forge:compileTestJava && node tools/owned-errors.mjs --task T14 --all-source-sets --owns-from port/tasks/T14-client-render-gui/GATES.md
  EXPECT: OWNED ERRORS 0
  EVIDENCE: pending

- [ ] G2: no 1.21-only API is left in the owned files (the residue list is every pattern row of port/API-DELTA.md that has a 1.20.1 replacement)
  CHECK: node tools/port-helper/lint/residue.mjs --owns-from port/tasks/T14-client-render-gui/GATES.md
  EXPECT: RESIDUE OK
  EVIDENCE: pending

- [ ] G3: no owned method keeps a 1.21 override signature that 1.20.1 would silently never call (load/save with a provider, useItemOn, useWithoutItem, appendHoverText with a context, implicit components, getCloneItemStack with LevelReader, ...)
  CHECK: node tools/port-helper/lint/silent-override.mjs --owns-from port/tasks/T14-client-render-gui/GATES.md
  EXPECT: SILENT-OVERRIDE OK
  EVIDENCE: pending

- [ ] G4: every GUI sprite the 1.21.1 code draws exists as a standalone texture with the original PNG bytes, and no `blitSprite` call is left
  CHECK: node tools/port-helper/compare/sprites.mjs --owns-from port/tasks/T14-client-render-gui/GATES.md
  EXPECT: /SPRITES OK (\d+)\/\1/
  EVIDENCE: pending

- [ ] G5: planted fault: sprites.mjs catches a temp copy with one sprite PNG byte changed
  CHECK: node tools/port-helper/compare/sprites.mjs --plant
  EXPECT: PLANTED CAUGHT
  EVIDENCE: pending

- [ ] G6: port/timelog/T14.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T14
  EXPECT: TIMELOG OK T14
  EVIDENCE: pending

- [ ] G7: an Opus advisor reviewed this task's final diff and gate output: port/notes/T14/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T14 --owns-from port/tasks/T14-client-render-gui/GATES.md
  EXPECT: REVIEW OK T14
  EVIDENCE: pending

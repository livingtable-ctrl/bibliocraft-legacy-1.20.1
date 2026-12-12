# Gates: T2 Port helper: import and constant rewrite script (K1, K3, K4)

OWNS: tools/port-helper/rewrite/**, port/tasks/T2-rewrite-imports/**, port/timelog/T2.md, port/notes/T2/**

Scope: A Node script that rewrites the 1.21 imports Seam Kit stands in for (K1) and the constants K3 (`ItemStack.STREAM_CODEC` -> `SeamCodecs.ITEM_STACK` and the rest) and K4 (`ResourceLocation.fromNamespaceAndPath/parse` -> `Ids.of/parse`), with the mapping table generated from the `seamkit-common` jar's class list. Dry run by default: it prints a diff and changes nothing until `--apply`. Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate. Model Sonnet / medium (R1), tier mechanical, 0.75 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T2-rewrite-imports/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [ ] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T2-rewrite-imports/GATES.md
  EXPECT: LINT OK
  EVIDENCE: pending

- [ ] G1: golden test: applied to the upstream originals of Seam Kit's API-shape copies (git 52b2346), the script produces exactly those copies' Seam Kit import lines and K3/K4 lines for every copied file
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --golden ../../../seamkit/common/src/apishape
  EXPECT: /GOLDEN OK \d+\/\d+ files/
  EVIDENCE: pending

- [ ] G2: every simple name in the mapping table exists as a public class in libs/seamkit-common-0.1.0+1.20.1.jar, and every 1.21 class the K1 rule lists is in the table
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --check-table libs/seamkit-common-0.1.0+1.20.1.jar
  EXPECT: TABLE OK
  EVIDENCE: pending

- [ ] G3: planted faults: a dry run leaves a temp tree byte-identical; a planted `Deque#getFirst` line and a planted non-K import are left alone; a planted `BlockPos.STREAM_CODEC` is rewritten
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --control
  EXPECT: CONTROL OK 3/3
  EVIDENCE: pending

- [ ] G4: port/timelog/T2.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T2
  EXPECT: TIMELOG OK T2
  EVIDENCE: pending

- [ ] G5: an Opus advisor reviewed this task's final diff and gate output: port/notes/T2/review.md names the reviewed commit (still HEAD for the owned paths), quotes the verdict, and every finding has a fix commit or an accepted ruling
  CHECK: node tools/infra/check-review.mjs --task T2 --owns-from port/tasks/T2-rewrite-imports/GATES.md
  EXPECT: REVIEW OK T2
  EVIDENCE: pending

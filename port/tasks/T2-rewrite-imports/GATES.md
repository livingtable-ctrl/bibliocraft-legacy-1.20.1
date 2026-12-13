# Gates: T2 Port helper: import and constant rewrite script (K1, K3, K4)

OWNS: tools/port-helper/rewrite/**, port/tasks/T2-rewrite-imports/**, port/timelog/T2.md, port/notes/T2/**

Scope: A Node script that rewrites the 1.21 imports Seam Kit stands in for (K1) and the constants K3 (`ItemStack.STREAM_CODEC` -> `SeamCodecs.ITEM_STACK` and the rest) and K4 (`ResourceLocation.fromNamespaceAndPath/parse` -> `Ids.of/parse`), with the mapping table generated from the `seamkit-common` jar's class list. Dry run by default: it prints a diff and changes nothing until `--apply`. Stage B, wave 1. Needs: T1; T5 for the TIMELOG gate. Model Sonnet / medium (R1), tier mechanical, 0.75 pd, claims: none (Node only). Run from the port repository root: `node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-check.mjs" --cwd . port/tasks/T2-rewrite-imports/GATES.md`; a Gradle gate runs only while the claim file names this chat (R8). Gate text is the coordinator's (R18).

- [x] G0: this ledger states outcomes that can fail
  CHECK: node "%USERPROFILE%/.claude/skills/unlazy/scripts/gate-lint.mjs" port/tasks/T2-rewrite-imports/GATES.md
  EXPECT: LINT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=07733e266176f11bcd5661b301140eccfd5f1c32231b25a7995cc7d7d760a67a; exit=0; EXPECT=matched; output-sha256=48630b7361dd44ee870917b12c3d19b9d7bdea738aaca16bb04d4cab83b772d2; output-bytes=8; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G1: golden test: applied to the upstream originals of Seam Kit's API-shape copies (git 52b2346), the script produces exactly those copies' Seam Kit import lines that K1, K3 and K4 account for (the K2 `Components`, K7 `Payloads` and K8 `SeamImplicitComponents` imports are listed with their count and left out; an excerpt copy is compared on the names its kept code uses) and their K3/K4 lines, for every copied file; support stubs, which are not copies, are counted and skipped
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --golden ../../../seamkit/common/src/apishape
  EXPECT: /GOLDEN OK \d+\/\d+ files/
  EVIDENCE: automatic-evidence=v1; definition-sha256=6a9f1c26207c6a2ceb703e8f228bfad325380ac7184992520570c262f4c9efc3; exit=0; EXPECT=matched; output-sha256=d3bdf1226c48dffe0c133765f5aebfa7675d851d4fbcfd7b343ecf2e8a8ea59d; output-bytes=147; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G2: the golden test can fail: `--selftest` runs it on planted-fault temp copies of the API-shape tree (each case is listed in the header of rewrite.mjs) and every planted fault is caught
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --selftest --golden ../../../seamkit/common/src/apishape
  EXPECT: CONTROL OK selftest 19/19
  EVIDENCE: automatic-evidence=v1; definition-sha256=57a75b25fbd3513cb512c52e6af38b560d2810b39ecc35e6540157543b391bc2; exit=0; EXPECT=matched; output-sha256=41cfb6f89a1c7c280f2aacff7f84aed822430d33307a1477d16a562816acea8a; output-bytes=1195; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G3: every simple name in the mapping table exists as a public class in libs/seamkit-common-0.1.0+1.20.1.jar, and every 1.21 class the K1 rule lists is in the table
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --check-table libs/seamkit-common-0.1.0+1.20.1.jar
  EXPECT: TABLE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=8239c07a7d215d16f2677d90fa4cb66a2cb644fa74746bfcb86635862d8492db; exit=0; EXPECT=matched; output-sha256=587ed91da6ce8d8c884c4419851e47748ba9adf8f8f2ce3c885a02080fff19c5; output-bytes=9; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G4: planted faults: a dry run leaves a temp tree byte-identical; a planted `Deque#getFirst` line and a planted non-K import are left alone; a planted `BlockPos.STREAM_CODEC` is rewritten
  CHECK: node tools/port-helper/rewrite/rewrite.mjs --control
  EXPECT: CONTROL OK 3/3
  EVIDENCE: automatic-evidence=v1; definition-sha256=db6896badb05ad13ead1641d5e7745bd539a0c0e8082995fd2f9c7bcc098e5f0; exit=0; EXPECT=matched; output-sha256=9506404702616d7e77f256355a5463572bafb6ba238cf4d52ffaef20e61db024; output-bytes=291; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G5: port/timelog/T2.md logs every work session of this task by rule id, minutes, sites and who did the edit
  CHECK: node tools/port-helper/timelog/timelog.mjs check --task T2
  EXPECT: TIMELOG OK T2
  EVIDENCE: automatic-evidence=v1; definition-sha256=a474356831315c184cfe9d91cd86d4407a9f8e5fb292982d80f34405d1da7fe8; exit=0; EXPECT=matched; output-sha256=b094b9ecadf54970c9c4762d4a367ac26d6c79879adf9a1b4ed68aa0c56d2b15; output-bytes=35; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

- [x] G6: an Opus advisor reviewed this task's final diff and gate output: port/notes/T2/review.md names the reviewed commit (still HEAD for the owned paths, which have no uncommitted change), states the verdict, and the note is in the closed format of check-review: after normalisation (NFKC, format characters and default-ignorable code points removed except bidirectional controls, which are kept so a Reviewer or Info line holding one is refused, every kind of line break, trailing spaces trimmed) it holds only a "Reviewed commit:" first line, an optional "Reviewer:" line, one "Verdict: CLEAN|NOT CLEAN|LOW-ONLY" line, "Info:" lines, blank lines, (the Reviewer and Info lines are printable ASCII only and hold no F number, no "finding <n>" and no level word, in any letter case, once every hex word of 7 or more characters (such as a commit sha) is removed from the line; the checker guards against mistakes, not deliberate evasion, and an accepted-by-design list sits at the top of check-review.mjs), and a last "Findings:" section whose lines are "- F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>" (a commit that exists, is in HEAD's history and not upstream history, is a port commit newer than the found-at commit, and touches the owned paths; the found-at commit must exist and be in the reviewed commit's history) or "... | ACCEPTED ruling: <who, what>" (10 or more characters), or the single line "No findings." (once only, and not beside a finding); the verdict must be CLEAN or LOW-ONLY (a NOT CLEAN note is refused, R17: fixes of Critical, High and Medium findings need a fresh review), LOW-ONLY refuses "No findings." and Critical, High and Medium findings, and every other line is refused
  CHECK: node tools/infra/check-review.mjs --task T2 --owns-from port/tasks/T2-rewrite-imports/GATES.md
  EXPECT: REVIEW OK T2
  EVIDENCE: automatic-evidence=v1; definition-sha256=0a8bafa0fe78123f8d6914407d73ab75884e033163e950288b84b114cd556715; exit=0; EXPECT=matched; output-sha256=486ebc4f466001e7696f1de02c3839010c832cda2dcd4f38a6e3bd34ec22ad53; output-bytes=13; shell=C:\WINDOWS\system32\cmd.exe; cwd=<project root>; path=e04267cddda3/33 entries

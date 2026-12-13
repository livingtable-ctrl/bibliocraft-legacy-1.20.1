Reviewed commit: 851390a5
Reviewer: Opus advisor (fresh review of ea537880), polish commit scope-checked by Coordinator 4
Verdict: LOW-ONLY
Info: the last full review covered ea537880; the only later commit is 851390a5, which holds the polish round of that review (gate wording and two comments)
Info: the earlier review rounds (5d963150, 77af2875, 282f5d69, e75ad288, 31c43f79) each had their findings fixed and re-reviewed; their notes are under coordination/reviews and their fix commits are 4fc676b9, ebb2525a, e75ad288, 31c43f79, ea537880
Info: no gate or test was weakened since 5d963150; check-ci has 33 marked conditions and check-review 28, both caught by the mutation sweep
Info: the full reverify with real Gradle passes G0 to G20 at 851390a5, and the build.gradle guard was also run for real with GITHUB_ACTIONS set
Info: accepted-by-design lists sit at the top of check-ci.mjs and check-review.mjs

Findings:
- F1 (Low) [found ea537880]: G8 wording on the release jar, and G11 and G22 wording on the hex-word rule and on mistakes versus deliberate evasion | FIXED 851390a5
- F2 (Low) [found ea537880]: two comments gave the wrong reason for the build.gradle guard | FIXED 851390a5
- F3 (Low) [found ea537880]: the hand-over note RESUME.md was one step behind | FIXED 851390a5

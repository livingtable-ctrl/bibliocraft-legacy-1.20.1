# Proposed gate change (T6, for batch C; ruling R5-5)
T6 edits no ledger. The text to find occurs once in `ports/bibliocraft/plan/tools/make-ledgers.mjs` (line 122, the T6 G3 entry); the EXPECT does not change.

### 1. T6 G3 text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
every entry records whether its 1.20.1 item set (from the Forge 47.4.x and Minecraft 1.20.1 tag data) equals the 1.21.1 fixture, and each entry that does not names its advisor and coordinator ruling
````
After:
````text
every entry records whether its 1.20.1 item set (from the Forge 47.4.x and Minecraft 1.20.1 tag data) equals the 1.21.1 fixture restricted to items that exist in 1.20.1 (existence read from the Minecraft 1.20.1 data), lists the 1.21-only items it dropped, and each entry that is not equal names its advisor and coordinator ruling
````
EXPECT stays `/TAG MAP COMPLETE (\\d+)\\/\\1, \\d+ exact, \\d+ ruled/`. Measured now: `TAG MAP COMPLETE 37/37, 37 exact, 0 ruled`.

**Counts, reconciled:** the 37 entries are the 36 distinct `c:` tags of the generated data plus `c:experience`, which only the code names (`Tags.Fluids.EXPERIENCE`). The 21 code constants map onto 21 of those 37 tags (20 are also in the generated data). 18 entries are mapped to a `forge:` or vanilla tag and 19 are port-shipped (`c:dyed/*` x16, `c:player_workstations/crafting_tables`, `c:experience`, and `c:tools`, built from tags and ids); the earlier "35 exact, 30 mapped, 18 shipped" in my message was a miscount.

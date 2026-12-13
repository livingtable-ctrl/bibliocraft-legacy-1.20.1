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

---
# Proposed gate change batch D (T6, ruling R5-11): T16 G4
T6's own G2 is unchanged: its eleven planted faults and the count 11 stay (the new generated controls are extra labelled lines of `generated.mjs --control`). Only T16 G4's rewrite list changes. The text to find occurs once in `ports/bibliocraft/plan/tools/make-ledgers.mjs` (T16 G4); EXPECT unchanged.

Before:
````text
equal after only the declared rewrites (plural folders, tag-map.json, result `item`, advancement item predicates, `forge:` keys, `seamkit:copy_components`)
````
After:
````text
equal after only the declared rewrites (plural folders, tag-map.json, result `item`, advancement item predicates (an item id becomes a one-element `items` list, a `#tag` becomes `tag`, never an `items` list of tags), `neoforge:conditions` becomes `conditions` with `forge:` condition type ids, other `neoforge:` keys become `forge:`, `seamkit:copy_components`, result `components` becomes Forge `nbt` in Seam Kit's encoding (`minecraft:dyed_color` becomes `display.color`; a component with no determined encoding stops the tool), and the three 1.20.1 datagen defaults `sends_telemetry_event: false` on advancements, `show_notification: true` on shaped recipes and a result `count` of 1 left out, each accepted only with that value in that file kind), a `components` key left in the output is refused
````
Controls in `generated.mjs --control` (extra labelled lines): `"items":["#forge:ingots/gold"]` in an advancement, `forge:conditions` on a recipe, a leftover result `components`, a wrong `sends_telemetry_event`, a wrong `show_notification`, and a correct dyed result written as SNBT string accepted.

Facts behind it: Seam Kit's `VanillaAccessors.dyedColor` stores the colour as `putInt("color", rgb)` in the item's `display` compound (tooltip flag = HideFlags bit 64, set only when false). The 15 dyed `sword_pedestal` results carry only `minecraft:dyed_color {rgb}`. T16's datagen may write the nbt as the object `{"display":{"color":N}}` or the SNBT string `{display:{color:N}}`; both are accepted.

---
# Proposed new T6 gate (batch D, ruling R5-12): the generated.mjs controls fail a gate
`generated.mjs --control` now counts every case (the 2 selftest cases plus 12 declared-rewrite cases, `CONTROL OK generated 14/14`); T6 G2's `selftest --control` still runs exactly its eleven. Mutation-checked: disabling any one of the tag predicate rule, `conditions` rename, `sends_telemetry_event` default, `show_notification` default, the leftover-components refusal or the count-1 omission turns `--control` into `CONTROL FAILED generated 13/14`.

Add as T6 G8 (the next free number; G7 is the review gate):
- Text: `generated.mjs --control` catches, on temp copies, each declared-rewrite fault: a changed blockstate variant, an unmapped `c:` tag, a planted tag entry that differs in an item that exists on 1.20.1, a dropped 1.21-only item that is not listed, a recipe result left as `id`, an advancement item predicate left as a string, an advancement `#tag` written as an `items` list, `forge:conditions` on a recipe, a leftover result `components`, a result count of 1 written out, a wrong `sends_telemetry_event`, a wrong `show_notification`, and a `neoforge:` key left in a recipe; and it accepts a correct dyed result written as an SNBT string
- CHECK: `node tools/port-helper/compare/generated.mjs --control`
- EXPECT: `/CONTROL OK generated 14\/14/` (in make-ledgers.mjs source: `'/CONTROL OK generated 14\\/14/'`)

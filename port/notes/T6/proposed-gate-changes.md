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
# Proposed new T6 gate (batch D, rulings R5-12 and round 2): the rewrite and round-fix controls fail a gate
`selftest.mjs --extra` runs every control the eleven of G2 do not count: `generated.mjs`'s 14 cases (declared rewrites), 15 more (eight hand-written golden pairs, three R5-13/14/15 missing-id cases, two further plants for them and one for a wrong replacement in `golden-shapes.json`, which do not depend on the upstream tree, and an empty port-shipped tag), a swapped codec field order, a payload registered in two directions, and a coverage run over a failed log. G2's `selftest --control` still runs exactly its eleven. Mutation-checked on temp copies: removing the tag predicate rule, the `conditions` rename, the `sends_telemetry_event` default, the `show_notification` default, the `neoforge:` type-id rewrite, the count-1 omission, the leftover-components refusal, the nbt encoding, CODEC-REORDERED, direction-conflict and the coverage guard each give CONTROL FAILED. (Correction: the first version of this note claimed this for the two defaults and the type-id rewrite with only tree-derived controls; that was wrong and the golden pairs fix it.)

Add as T6 G8 (G7 is the review gate):
- Text: the extra controls catch, on temp copies, each declared-rewrite fault, including a required `minecraft:ominous_bottle` tag entry and `minecraft:crafter` left in a fancy_crafter recipe (a changed blockstate variant, an unmapped `c:` tag, a tag entry differing in an item that exists on 1.20.1, a dropped 1.21-only item that is not listed, a recipe result left as `id`, an advancement item predicate left as a string, an advancement `#tag` written as an `items` list, `forge:conditions` on a recipe, a leftover result `components`, a result count of 1 written out, a wrong `sends_telemetry_event`, a wrong `show_notification`, a `neoforge:` key left in a recipe, an empty port-shipped tag), the eight hand-written 1.20.1 golden files are reproduced exactly by the rewrite, and a swapped codec field order, a payload registered in two directions and a coverage run over a failed log are each refused
- CHECK: `node tools/port-helper/compare/selftest.mjs --extra`
- EXPECT: superseded, see the FINAL section below

## T16 G4 addition (R5-13 to R5-15), to be added to the "After" text above after the datagen defaults clause
Before the closing "a `components` key left in the output is refused", add: `, any `minecraft:` item or block id that does not exist on 1.20.1 is refused unless it is on the declared substitution list (tools/port-helper/compare/substitutions.json: R5-14 the `minecraft:ominous_bottle` entry of potion_shelf_potions is written `{"id":"minecraft:ominous_bottle","required":false}`; R5-15 key C `minecraft:crafter` becomes `minecraft:dropper` in the 11 fancy_crafter recipes)`.
Existence is read from the Minecraft 1.20.1 client jar (fixture tools/gametest/fixtures/ids-1.20.1.json: 405 item names (lang keys plus smithing templates) and 1005 blockstate names). Measured switch-off check (each rule disabled on a temp copy, `generated.mjs --control` fails): tag predicate, conditions rename, sends_telemetry_event, show_notification, neoforge: type ids, count-1 omission, leftover components, nbt encoding, copy_components, both substitutions, the optional flag, the port-side missing-id refusal.

---
# FINAL wording after the redesign (ruling R5-18); this section supersedes the T16 G4 and G8 wording above
## T6 extra-controls gate (new, G8 by position until the coordinator renumbers)
- Text: the extra controls catch, on temp copies, each declared-rewrite fault and normaliser fault (a changed blockstate variant, an unmapped `c:` tag, a tag entry differing in an item that exists on 1.20.1, a dropped 1.21-only item that is not listed, a recipe result left as `id`, an advancement item predicate left as a string, an advancement `#tag` written as an `items` list, `forge:conditions` on a recipe, a leftover result `components`, a wrong result count, a wrong `sends_telemetry_event`, a wrong `show_notification`, a `neoforge:` key left in a recipe, a required `minecraft:ominous_bottle` tag entry, `minecraft:crafter` left in a fancy_crafter recipe, another replacement than the dropper, an empty port-shipped tag, a component with no Seam Kit encoding, a dyed_color with show_in_tooltip false, a required {"id"} tag entry missing on 1.20.1, a full compare with a missing file and an extra file), the eleven hand-written golden pairs are accepted in every listed 1.20.1 form and refused in every listed wrong form, and a swapped codec field order, a payload registered in two directions and a coverage run over a failed log are each refused
- CHECK: `node tools/port-helper/compare/selftest.mjs --extra`
- EXPECT: `/CONTROL OK extra 40\/40/` (make-ledgers.mjs source: `'/CONTROL OK extra 40\\/40/'`)
G2's `selftest --control` is unchanged (eleven).

## T16 G4 (replaces the earlier "After" text)
After (the rewrite list, then the normaliser):
````text
equal after only the declared rewrites (plural folders, tag-map.json, result `item`, advancement item predicates (an item id becomes a one-element `items` list, a `#tag` becomes `tag`, never an `items` list of tags), `neoforge:conditions` becomes `conditions` with `forge:` condition type ids, other `neoforge:` keys become `forge:`, `seamkit:copy_components`, result `components` becomes Forge `nbt` in Seam Kit's encoding (`minecraft:dyed_color` becomes `display.color`; a component with no determined encoding stops the tool), and the declared substitutions R5-14 (the `minecraft:ominous_bottle` entry of potion_shelf_potions is written `{"id":"minecraft:ominous_bottle","required":false}`) and R5-15 (key C `minecraft:crafter` becomes `minecraft:dropper` in the 11 fancy_crafter recipes)), with both sides passed through one normaliser that removes only what 1.20.1 treats as default or the same value (`sends_telemetry_event: false`, `show_notification: true` on shaped recipes, a result `count` of 1, the order of requirement lists and of the names inside them, SNBT written as a string versus an object, and a single-branch `forge:conditional` wrapper versus plain `conditions`); any `minecraft:` item or block id that does not exist on 1.20.1 is refused unless it is on the substitution list; a `components` key left in the output is refused
````
Existence of ids is read from the Minecraft 1.20.1 client jar (fixtures/ids-1.20.1.json). Switch-off check at this commit: each of the 18 rules (tag predicate, conditions rename, telemetry, show_notification, count, requirement names, requirement lists, SNBT, recipe flattening, advancement flattening, type ids, leftover components, nbt, copy_components, missing-id refusal, optional flag, replace substitution, plus the earlier ones) turns `generated.mjs --control` into CONTROL FAILED.

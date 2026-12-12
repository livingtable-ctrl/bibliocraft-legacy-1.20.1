# Required GameTest coverage (frozen in stage A; coordinator-edited only, like gate text, R18)

`tools/gametest/check-gametests.mjs --coverage port/tests/COVERAGE.md` (built by T6, not by the task it checks) passes only when, for sections 1-5:
- for every line below that starts with `- \``, at least one `@GameTest` method in `forge/src/test/java` has that exact name, or
  for a name ending in `*`, a name with that prefix;
- the last GameTest run reports each of them as passed.

Section 6 is outside that rule. It runs only in T19's modpack run (`--modpack-section`), because it needs the pack mods on the classpath.

T17 writes the tests, and T22 adds the tests for the upstream fixes it takes. Neither task edits this file. A change to it is a
gate-text request to the coordinator.

Expected values come from the 1.21.1 original (52b2346): fixtures extracted by `tools/gametest/extract-fixtures.mjs` (T6), or a
written rule that names the upstream file and line it was read from.

## 1. Content identity against 1.21.1
- `registry_ids_match_upstream`: every block, item, block entity, entity, menu, recipe type and serializer, sound and loot or number-provider id of 52b2346 exists, and no other id does.
- `blockstates_match_upstream`: for every block, the state properties and allowed values equal those in 52b2346's blockstate JSON.
- `recipes_match_upstream`: the recipe manager's `bibliocraft:` and `minecraft:` ids from this mod equal 52b2346's 1,490. The 4 Buzzier Bees recipes are present only when Buzzier Bees is loaded.
- `loot_all_blocks_match_upstream`: each block's loot table, rolled with a tool and without, gives 52b2346's drop.
- `tag_contents_match_upstream`: every tag in `tag-map.json` resolves on 1.20.1 to the item set of its 1.21.1 `c:` tag, restricted to items that exist in 1.20.1. The only differences allowed are those listed in `tag-map.json` with an advisor and coordinator ruling.

## 2. Save and load against 1.21.1
- `nbt_roundtrip_*`: one per block-entity and entity type. A filled instance is saved, loaded into a fresh one and compared field by field, and the saved NBT key set equals the one in the fixture from 52b2346's save code. The types are bookcase, clipboard, clock, cookie_jar, dinner_plate, disc_rack, display_case, fancy_armor_stand, fancy_crafter, fancy_sign, label, potion_shelf, printing_table, shelf, sword_pedestal, table, tool_rack, typewriter and the seat entity. The checker requires all 19 suffixes: `nbt_roundtrip_bookcase` and the rest.
- `component_roundtrip_*`: one per custom component (`big_book_content`, `written_big_book_content`, `clipboard_content`, `stockroom_catalog_content`, `typewriter_page`, `stored_position`). Each is encoded through its codec to NBT under `seamkit:components`, decoded and found equal; the JSON form equals the fixture written from 52b2346's codec.
- `vanilla_component_views_*`: the vanilla component reads the mod makes (dyed colour, written and writable book content, custom name, container, stored enchantments) round-trip on 1.20.1 NBT.

## 3. Interactions (one per merged useItemOn/useWithoutItem block; expected outcomes from the T9-T12 tables)
- `interaction_clock_*`, `interaction_grandfather_clock_*`, `interaction_desk_bell_*`, `interaction_dinner_plate_*`, `interaction_display_case_*`, `interaction_fancy_armor_stand_*`, `interaction_fancy_lantern_*`, `interaction_fancy_sign_*`, `interaction_wall_fancy_sign_*`, `interaction_label_*`, `interaction_printing_table_*`, `interaction_seat_*`, `interaction_table_*`, `interaction_typewriter_*`, `interaction_bookcase_*`, `interaction_shelf_*`, `interaction_tool_rack_*`, `interaction_potion_shelf_*`
  - Each covers: an empty hand, a matching item, a non-matching item, sneaking, and the off-hand.

## 4. The port plan's checklist
- `hopper_insert_*`: one per inventory block (bookcase, cookie_jar, dinner_plate, disc_rack, display_case, fancy_armor_stand, fancy_crafter, label, potion_shelf, shelf, sword_pedestal, table, tool_rack, typewriter). Insert through the Forge item capability, save, reload and assert the contents.
- `clipboard_drop_and_place`: set content, break, check that the drop carries it (`seamkit:copy_components`), re-place and read it back.
- `sword_pedestal_mending_repair`: the repair from XP equals 1.21.1's (`xp * 2 * repair ratio`, upstream file and line cited).
- `sword_pedestal_dye_survives`: dye the item through the vanilla dye recipe, place it, break it, and the colour is kept.
- `printing_table_cloning`, `printing_table_merging`, `printing_table_binding_typewriter_pages`, `printing_table_xp_cost`, `printing_table_cloning_blacklist`
- `seat_mount_dismount`
- `lantern_flint_and_steel`, `lantern_fire_charge_by_hand`, `sign_axe_unwax`: a hand-used fire charge lights it, as NeoForge 21.1's patched `FireChargeItem#useOn` does
- `lock_and_key_refuses`
- `stockroom_catalog_request`

## 5. Ports the plan did not list
- `crafting_fancy_crafter`, `crafting_big_book_cloning`, `crafting_typewriter_page_cloning`: the `CraftingInput` -> `CraftingContainer` ports give 1.21.1's results and remainders.
- `dispenser_flint_and_steel_lights_fancy_lantern`: as NeoForge 21.1's patched flint-and-steel dispenser behaviour does.
- `dispenser_fire_charge_does_not_light_fancy_lantern`: in NeoForge 21.1 a dispensed fire charge only shoots a fireball, and that path is unpatched.
- `dispenser_vanilla_behaviour_kept`, which checks identity, not just outcome:
  - the registry entry for flint and steel is the port's wrapper;
  - the wrapper's delegate is the same object (`==`) the registry held before the port wrapped it, recorded at that moment;
  - that object's class is not a port class;
  - the fire-charge entry is not a port class;
  - the dispensers still light TNT and a campfire.

## 6. Modpack smoke and XP fluid (T19 only; outside the sections 1-5 rule; mods and versions picked by T19 under the owner's download OK of 2026-12-12)
- The pack: Create, Quark, Supplementaries, Create: Enchantment Industry (an XP-fluid mod), JEI.
- `tools/gametest/check-modpack-log.mjs` (T6) passes only on a server log that:
  - reaches "Done";
  - has no ERROR line from `bibliocraft` or `seamkit`;
  - has no tag-conflict or unknown-tag warning that names `bibliocraft`.
- `xp_fluid_from_other_mod`: in that pack, the XP-fluid mod's fluid is accepted into the iron printing table's tank through the Forge fluid capability.

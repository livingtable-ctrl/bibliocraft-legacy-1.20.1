# Why `neoforge:conditions` becomes `conditions` (not `forge:conditions`)

Source: the Forge 1.20.1-47.4.10 sources jar (checked 2026-12-12 by T4, re-checkable from the Gradle cache).
- Recipes: patches/net/minecraft/world/item/crafting/RecipeManager.java.patch line 29 calls `CraftingHelper.processConditions(json, "conditions", ...)`.
- Advancements: net/minecraftforge/common/crafting/ConditionalAdvancement.java reads `"conditions"` (lines 41, 49; writes it at line 122).
- `forge:conditions` is read only in net/minecraftforge/common/crafting/conditions/ICondition.java (lines 26, 29), for datapack registries; Bibliocraft ships none.
Type ids stay `forge:`: `forge:mod_loaded` (field `modid`) and `forge:intersection` (field `children`). Upstream 52b2346 has 4 files with the key (soul fancy lantern recipes and advancements, mod_loaded buzzier_bees), 4 mod_loaded and 32 intersection uses; no other `neoforge:` id.
Ruling: Coordinator 5, R5-2, option (a). resources.mjs --check flags a stray `forge:conditions` (kind FORGE-CONDITIONS-KEY).

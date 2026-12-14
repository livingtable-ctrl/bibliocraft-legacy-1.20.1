# F1 / ruling R5-36: loot table conditions on Forge 47.4.10 (no mixin, no AT, no coremod)

Code: init/LootTableConditions.java (registered in BCEventHandler.init on the Forge bus); the datagen provider writes `forge:conditions`.

Classes and lines relied on (Forge 47.4.10 sources jar, Minecraft 1.20.1):
- ReloadableServerResources#loadResources (lines 74-78): creates the resources, `listeners.addAll(ForgeEventFactory.onResourceReload(...))` posts AddReloadListenerEvent, then `SimpleReloadInstance.create(...)` calls `reload(...)` of each listener in list order on the calling thread.
- LootDataManager#reload (lines 37-46) and scheduleElementParse (lines 49-61): the vanilla listener is called FIRST and runs scanDirectory and `LootDataType#deserialize` for every table inside `CompletableFuture.runAsync(..., backgroundExecutor)`.
- ForgeHooks#getLootTableDeserializer (lines 844-858) and loadLootTable (861-893): `gson.fromJson` first, then, for a table that is not from a world datapack (`!custom`), `ForgeEventFactory.loadLootTable` posts LootTableLoadEvent from that background task.
- ForgeEventFactory#loadLootTable (713-719): a cancelled event returns `LootTable.EMPTY`.
- LootTableLoadEvent: cancelable, server side only; world-save datapack tables do not fire it.
- ICondition#shouldRegisterEntry(JsonElement) (22-30): reads `forge:conditions` with CraftingHelper#processConditions and `IContext.TAGS_INVALID`.
- AddReloadListenerEvent#addListener wraps the listener in WrappedStateAwareListener (calls reload only while `ModLoader.isLoadingStateValid()`).

Ordering proof: the parse tasks (and so the LootTableLoadEvent handler) can start before our listener's `reload(...)` is called, because LootDataManager precedes it in the list. So the handler does not assume an order: it waits (30 s cap) on a `CompletableFuture<ResourceManager>` that is replaced in AddReloadListenerEvent (before any `reload(...)` call of that reload) and completed in our listener's `reload(...)`. `reload(...)` runs on the calling thread, which only starts listeners and never waits for a background task, so the wait ends and cannot deadlock. The handler then reads the raw JSON of that table from the reload's ResourceManager (the same top pack the scan uses) and evaluates its conditions. A table whose conditions fail is emptied before it is stored: the condition decision is made per table, before the table reaches LootDataManager#apply.

Known differences from 1.21.1 (to the coordinator):
- A table that fails its conditions is the empty table, not absent.
- A table whose conditions fail AND whose JSON does not parse (for example it names an item of an absent mod) throws inside `gson.fromJson`, before the event exists: the table is still not loaded, but Forge logs one "Couldn't parse element" error. Only a mixin could avoid that line.
- Conditions on tags are evaluated with TAGS_INVALID (Forge's own default for non-recipe JSON), as Forge does for its other JSON.

Contract for T17: a GameTest (or the datapack run) with one loot table carrying `forge:conditions` = [`forge:false`] must load as the empty table, one with [`forge:true`] must load normally; a table with no conditions is unchanged. (No unit control is possible in T8's owned paths: the test source set is T17's and Minecraft classes need the game classpath.)

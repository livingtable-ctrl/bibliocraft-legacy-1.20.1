package com.github.minecraftschurlimods.bibliocraft.init;

import com.google.gson.JsonElement;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import com.mojang.logging.LogUtils;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.packs.resources.PreparableReloadListener;
import net.minecraft.server.packs.resources.Resource;
import net.minecraft.server.packs.resources.ResourceManager;
import net.minecraft.util.profiling.ProfilerFiller;
import net.minecraftforge.common.crafting.conditions.ICondition;
import net.minecraftforge.event.AddReloadListenerEvent;
import net.minecraftforge.event.LootTableLoadEvent;
import org.jetbrains.annotations.ApiStatus;
import org.slf4j.Logger;

import java.io.IOException;
import java.io.Reader;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * API-DIFF AD-L1: NeoForge 1.21.1 skips a loot table whose {@code neoforge:conditions} fail; Forge 47 reads conditions on recipes and advancements only.
 * This class reads the {@code forge:conditions} of every loot table from its raw JSON and cancels the {@link LootTableLoadEvent} of a table whose conditions fail,
 * which makes Forge replace the table with the empty table. No mixin, access transformer or coremod is involved.
 * <p>
 * Ordering (Forge 47.4.10): {@code ReloadableServerResources#loadResources} creates the resources, posts {@link AddReloadListenerEvent}, then
 * {@code SimpleReloadInstance.create} calls {@code reload(...)} of every listener one after the other on the calling thread.
 * {@code LootDataManager#reload} (a vanilla listener, called first) schedules its parsing on the background executor, and
 * {@code ForgeHooks#loadLootTable} fires {@link LootTableLoadEvent} from those background tasks. Because the parse tasks can start before this class's listener
 * is reached, the event handler waits on a future that this class's listener completes with the reload's {@link ResourceManager}: the future is replaced in
 * {@link #onAddReloadListeners(AddReloadListenerEvent)} (before any {@code reload(...)} call) and completed in {@code reload(...)} on the calling thread,
 * which never waits for a background task, so the wait cannot deadlock.
 */
@ApiStatus.Internal
public final class LootTableConditions {
    private static final Logger LOGGER = LogUtils.getLogger();
    private static volatile CompletableFuture<ResourceManager> manager = new CompletableFuture<>();

    private LootTableConditions() {
    }

    /**
     * Starts a new reload: replaces the future and adds the listener that completes it.
     */
    @ApiStatus.Internal
    public static void onAddReloadListeners(AddReloadListenerEvent event) {
        CompletableFuture<ResourceManager> future = new CompletableFuture<>();
        manager = future;
        event.addListener(new PreparableReloadListener() {
            @Override
            public CompletableFuture<Void> reload(PreparationBarrier barrier, ResourceManager resourceManager, ProfilerFiller preparationsProfiler, ProfilerFiller reloadProfiler, Executor backgroundExecutor, Executor gameExecutor) {
                future.complete(resourceManager);
                return barrier.<Void>wait(null);
            }
        });
    }

    /**
     * Cancels the load of a loot table whose {@code forge:conditions} fail.
     */
    @ApiStatus.Internal
    public static void onLootTableLoad(LootTableLoadEvent event) {
        ResourceManager resourceManager;
        try {
            resourceManager = manager.get(30, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return;
        } catch (TimeoutException | java.util.concurrent.ExecutionException e) {
            LOGGER.warn("Could not check the conditions of loot table {}", event.getName(), e);
            return;
        }
        ResourceLocation name = event.getName();
        Optional<Resource> resource = resourceManager.getResource(new ResourceLocation(name.getNamespace(), "loot_tables/" + name.getPath() + ".json"));
        if (resource.isEmpty()) return;
        try (Reader reader = resource.get().openAsReader()) {
            if (!shouldLoad(JsonParser.parseReader(reader))) {
                event.setCanceled(true);
            }
        } catch (IOException | JsonParseException e) {
            LOGGER.debug("Could not read the conditions of loot table {}", name, e);
        }
    }

    /**
     * @param json The raw JSON of a loot table.
     * @return Whether the table's {@code forge:conditions}, if any, all hold.
     */
    public static boolean shouldLoad(JsonElement json) {
        return ICondition.shouldRegisterEntry(json);
    }
}

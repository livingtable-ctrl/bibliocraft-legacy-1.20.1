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
 * {@code LootDataManager#reload} (a vanilla listener, second of the five vanilla ones and so before every mod listener) schedules its parsing on the background executor, and
 * {@code ForgeHooks#loadLootTable} fires {@link LootTableLoadEvent} from those background tasks. Because the parse tasks can start before this class's listener
 * is reached, the event handler waits on a future that this class's listener completes with the reload's {@link ResourceManager}: the future is replaced in
 * {@link #onAddReloadListeners(AddReloadListenerEvent)} (before any {@code reload(...)} call) and completed in {@code reload(...)} on the calling thread,
 * which never waits for a background task, so the wait cannot deadlock.
 */
@ApiStatus.Internal
public final class LootTableConditions {
    private static final Logger LOGGER = LogUtils.getLogger();
    /** Completed with null until the first reload: no reload is in progress, so there is nothing to wait for and the check is skipped. */
    private static volatile CompletableFuture<ResourceManager> manager = CompletableFuture.completedFuture(null);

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
                // The apply stage runs after every listener passed the barrier (the parse of LootDataManager included): the finished reload no longer keeps its resource manager reachable.
                return barrier.<Void>wait(null).thenRunAsync(() -> {
                    if (manager == future) manager = CompletableFuture.completedFuture(null);
                }, gameExecutor);
            }
        });
    }

    /**
     * Cancels the load of a loot table whose {@code forge:conditions} fail.
     */
    @ApiStatus.Internal
    public static void onLootTableLoad(LootTableLoadEvent event) {
        ResourceManager resourceManager;
        CompletableFuture<ResourceManager> future = manager;
        try {
            resourceManager = future.get(30, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return;
        } catch (TimeoutException e) {
            // The listener was not reached within 30 s (an earlier listener blocked the calling thread, or ours was skipped): fail open, and fail fast for the remaining tables of this reload.
            if (future.completeExceptionally(e)) {
                LOGGER.error("Loot table conditions are not checked: the Bibliocraft reload listener was not reached within 30 s (first table {})", event.getName(), e);
            }
            return;
        } catch (java.util.concurrent.ExecutionException | java.util.concurrent.CancellationException e) {
            return;
        }
        if (resourceManager == null) return;
        ResourceLocation name = event.getName();
        Optional<Resource> resource = resourceManager.getResource(new ResourceLocation(name.getNamespace(), "loot_tables/" + name.getPath() + ".json"));
        if (resource.isEmpty()) return;
        try (Reader reader = resource.get().openAsReader()) {
            if (!shouldLoad(JsonParser.parseReader(reader))) {
                event.setCanceled(true);
            }
        } catch (IOException e) {
            LOGGER.debug("Could not read the conditions of loot table {}", name, e);
        } catch (RuntimeException e) {
            // Fail open, as on a timeout: a condition that cannot be evaluated (unknown or malformed type, tag condition under TAGS_INVALID, bad id) leaves the table loaded.
            LOGGER.error("Could not evaluate the forge:conditions of loot table {}; the table is loaded as it is", name, e);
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

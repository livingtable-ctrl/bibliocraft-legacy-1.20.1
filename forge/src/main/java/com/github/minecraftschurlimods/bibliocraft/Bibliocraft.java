package com.github.minecraftschurlimods.bibliocraft;

import com.github.minecraftschurlimods.bibliocraft.api.BibliocraftApi;
import com.github.minecraftschurlimods.bibliocraft.apiimpl.BibliocraftWoodTypeRegistryImpl;
import com.github.minecraftschurlimods.bibliocraft.init.BCRegistries;
import io.github.livingtablectrl.seamkit.component.SeamLoot;
import net.minecraftforge.eventbus.api.IEventBus;
import com.github.minecraftschurlimods.bibliocraft.client.BibliocraftClient;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.fml.ModLoadingContext;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.loading.FMLEnvironment;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;

@Mod(value = BibliocraftApi.MOD_ID)
public final class Bibliocraft {
    public Bibliocraft() {
        // API-DIFF AD-L1: Forge 47 passes no bus to the mod constructor; the mod event bus comes from the loading context.
        IEventBus bus = FMLJavaModLoadingContext.get().getModEventBus();
        // Seam Kit: registers the seamkit:copy_components loot function type; must run in the constructor, before the registry events.
        SeamLoot.enableCopyComponents();
        BCEventHandler.init(bus);
        ((BibliocraftWoodTypeRegistryImpl) BibliocraftApi.getWoodTypeRegistry()).register();
        BCRegistries.init(bus);
        // Seam Kit: payloads are registered during mod construction on Forge (before the first registry event).
        BCEventHandler.registerPayloadHandlers();
        // API-DIFF AD-L1: Forge 47 has no dist-specific @Mod, so the client entry point is constructed here.
        if (FMLEnvironment.dist == Dist.CLIENT) {
            new BibliocraftClient(ModLoadingContext.get().getActiveContainer(), bus);
        }
    }
}

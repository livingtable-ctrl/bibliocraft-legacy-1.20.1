package com.github.minecraftschurlimods.bibliocraft.init;

import com.github.minecraftschurlimods.bibliocraft.api.BibliocraftApi;
import net.minecraft.core.registries.Registries;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.inventory.MenuType;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.crafting.RecipeSerializer;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.storage.loot.providers.number.LootNumberProviderType;
import net.minecraftforge.eventbus.api.IEventBus;
import net.minecraftforge.registries.DeferredRegister;

public interface BCRegistries {
    // @formatter:off
    // API-DIFF AD-L2: the 1.21 registers for blocks, items and data component types are plain registers on Forge 47; the data component types go through Seam Kit (BCDataComponents), not a game registry.
    // API-DIFF AD-C2 absent: DATA_COMPONENTS
    DeferredRegister<Block>                  BLOCKS             = DeferredRegister.create(Registries.BLOCK,                      BibliocraftApi.MOD_ID);
    DeferredRegister<Item>                   ITEMS              = DeferredRegister.create(Registries.ITEM,                       BibliocraftApi.MOD_ID);
    DeferredRegister<CreativeModeTab>        CREATIVE_TABS      = DeferredRegister.create(Registries.CREATIVE_MODE_TAB,          BibliocraftApi.MOD_ID);
    DeferredRegister<BlockEntityType<?>>     BLOCK_ENTITIES     = DeferredRegister.create(Registries.BLOCK_ENTITY_TYPE,          BibliocraftApi.MOD_ID);
    DeferredRegister<EntityType<?>>          ENTITIES           = DeferredRegister.create(Registries.ENTITY_TYPE,                BibliocraftApi.MOD_ID);
    DeferredRegister<MenuType<?>>            MENUS              = DeferredRegister.create(Registries.MENU,                       BibliocraftApi.MOD_ID);
    DeferredRegister<LootNumberProviderType> NUMBER_PROVIDERS   = DeferredRegister.create(Registries.LOOT_NUMBER_PROVIDER_TYPE,  BibliocraftApi.MOD_ID);
    DeferredRegister<RecipeType<?>>          RECIPE_TYPES       = DeferredRegister.create(Registries.RECIPE_TYPE,                BibliocraftApi.MOD_ID);
    DeferredRegister<RecipeSerializer<?>>    RECIPE_SERIALIZERS = DeferredRegister.create(Registries.RECIPE_SERIALIZER,          BibliocraftApi.MOD_ID);
    DeferredRegister<SoundEvent>             SOUND_EVENTS       = DeferredRegister.create(Registries.SOUND_EVENT,                BibliocraftApi.MOD_ID);
    // @formatter:on

    /**
     * Central registration method. Classloads the registration classes and registers the registries to the mod bus.
     */
    static void init(IEventBus bus) {
        BCBlocks.init();
        BCItems.init();
        BCCreativeTabs.init();
        BCDataComponents.init();
        BCBlockEntities.init();
        BCEntities.init();
        BCMenus.init();
        BCRecipes.init();
        BCSoundEvents.init();
        BLOCKS.register(bus);
        ITEMS.register(bus);
        CREATIVE_TABS.register(bus);
        BLOCK_ENTITIES.register(bus);
        ENTITIES.register(bus);
        MENUS.register(bus);
        NUMBER_PROVIDERS.register(bus);
        RECIPE_TYPES.register(bus);
        RECIPE_SERIALIZERS.register(bus);
        SOUND_EVENTS.register(bus);
    }
}

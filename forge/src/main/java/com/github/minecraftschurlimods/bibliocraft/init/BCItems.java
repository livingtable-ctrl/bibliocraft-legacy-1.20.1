package com.github.minecraftschurlimods.bibliocraft.init;

import com.github.minecraftschurlimods.bibliocraft.api.woodtype.BibliocraftWoodType;
import com.github.minecraftschurlimods.bibliocraft.content.bigbook.BigBookItem;
import com.github.minecraftschurlimods.bibliocraft.content.clipboard.ClipboardItem;
import com.github.minecraftschurlimods.bibliocraft.content.clock.FancyClockItem;
import com.github.minecraftschurlimods.bibliocraft.content.discrack.DiscRackItem;
import com.github.minecraftschurlimods.bibliocraft.content.displaycase.DisplayCaseItem;
import com.github.minecraftschurlimods.bibliocraft.content.fancysign.FancySignItem;
import com.github.minecraftschurlimods.bibliocraft.content.lockandkey.LockAndKeyItem;
import com.github.minecraftschurlimods.bibliocraft.content.plumbline.PlumbLineItem;
import com.github.minecraftschurlimods.bibliocraft.content.redstonebook.RedstoneBookItem;
import com.github.minecraftschurlimods.bibliocraft.content.seat.SeatBackItem;
import com.github.minecraftschurlimods.bibliocraft.content.seat.SeatBackType;
import com.github.minecraftschurlimods.bibliocraft.content.slottedbook.SlottedBookItem;
import com.github.minecraftschurlimods.bibliocraft.content.stockroomcatalog.StockroomCatalogItem;
import com.github.minecraftschurlimods.bibliocraft.init.item.SwordPedestalItem;
import com.github.minecraftschurlimods.bibliocraft.content.tapemeasure.TapeMeasureItem;
import com.github.minecraftschurlimods.bibliocraft.content.typewriter.TypewriterPage;
import com.github.minecraftschurlimods.bibliocraft.content.typewriter.TypewriterPageItem;
import com.github.minecraftschurlimods.bibliocraft.util.block.ColoredWoodTypeBlockItem;
import com.github.minecraftschurlimods.bibliocraft.util.holder.ColoredDeferredHolder;
import com.github.minecraftschurlimods.bibliocraft.util.holder.ColoredWoodTypeDeferredHolder;
import com.github.minecraftschurlimods.bibliocraft.util.holder.WoodTypeDeferredHolder;
import io.github.livingtablectrl.seamkit.component.Components;
import io.github.livingtablectrl.seamkit.component.DataComponentType;
import io.github.livingtablectrl.seamkit.component.DataComponents;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.DoubleHighBlockItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.Block;
import net.minecraftforge.registries.RegistryObject;

import java.util.function.Function;
import java.util.function.Supplier;

public interface BCItems {
    Item.Properties PROPERTIES = new Item.Properties();

    // @formatter:off
    WoodTypeDeferredHolder<Item, BlockItem>           BOOKCASE          = woodenBlock("bookcase",          BCBlocks.BOOKCASE);
    WoodTypeDeferredHolder<Item, DoubleHighBlockItem> FANCY_ARMOR_STAND = woodenBlock("fancy_armor_stand", wood -> new DoubleHighBlockItem(BCBlocks.FANCY_ARMOR_STAND.get(wood), PROPERTIES));
    WoodTypeDeferredHolder<Item, FancyClockItem>      FANCY_CLOCK       = woodenBlock("fancy_clock",       FancyClockItem::new);
    WoodTypeDeferredHolder<Item, FancySignItem>       FANCY_SIGN        = woodenBlock("fancy_sign",        FancySignItem::new);
    WoodTypeDeferredHolder<Item, BlockItem>           FANCY_CRAFTER     = woodenBlock("fancy_crafter",     BCBlocks.FANCY_CRAFTER);
    WoodTypeDeferredHolder<Item, DoubleHighBlockItem> GRANDFATHER_CLOCK = woodenBlock("grandfather_clock", wood -> new DoubleHighBlockItem(BCBlocks.GRANDFATHER_CLOCK.get(wood), PROPERTIES));
    WoodTypeDeferredHolder<Item, BlockItem>           LABEL             = woodenBlock("label",             BCBlocks.LABEL);
    WoodTypeDeferredHolder<Item, BlockItem>           POTION_SHELF      = woodenBlock("potion_shelf",      BCBlocks.POTION_SHELF);
    WoodTypeDeferredHolder<Item, BlockItem>           SHELF             = woodenBlock("shelf",             BCBlocks.SHELF);
    WoodTypeDeferredHolder<Item, BlockItem>           TABLE             = woodenBlock("table",             BCBlocks.TABLE);
    WoodTypeDeferredHolder<Item, BlockItem>           TOOL_RACK         = woodenBlock("tool_rack",         BCBlocks.TOOL_RACK);
    ColoredWoodTypeDeferredHolder<Item, BlockItem>    DISPLAY_CASE      = new ColoredWoodTypeDeferredHolder<>(BCRegistries.ITEMS, "display_case",     DisplayCaseItem::new);
    ColoredWoodTypeDeferredHolder<Item, BlockItem>    SEAT              = new ColoredWoodTypeDeferredHolder<>(BCRegistries.ITEMS, "seat",             (wood, color) -> new ColoredWoodTypeBlockItem(BCBlocks.SEAT, wood, color));
    ColoredWoodTypeDeferredHolder<Item, SeatBackItem> SMALL_SEAT_BACK   = new ColoredWoodTypeDeferredHolder<>(BCRegistries.ITEMS, "small_seat_back",  (wood, color) -> new SeatBackItem(BCBlocks.SEAT_BACK, wood, color, SeatBackType.SMALL));
    ColoredWoodTypeDeferredHolder<Item, SeatBackItem> RAISED_SEAT_BACK  = new ColoredWoodTypeDeferredHolder<>(BCRegistries.ITEMS, "raised_seat_back", (wood, color) -> new SeatBackItem(BCBlocks.SEAT_BACK, wood, color, SeatBackType.RAISED));
    ColoredWoodTypeDeferredHolder<Item, SeatBackItem> FLAT_SEAT_BACK    = new ColoredWoodTypeDeferredHolder<>(BCRegistries.ITEMS, "flat_seat_back",   (wood, color) -> new SeatBackItem(BCBlocks.SEAT_BACK, wood, color, SeatBackType.FLAT));
    ColoredWoodTypeDeferredHolder<Item, SeatBackItem> TALL_SEAT_BACK    = new ColoredWoodTypeDeferredHolder<>(BCRegistries.ITEMS, "tall_seat_back",   (wood, color) -> new SeatBackItem(BCBlocks.SEAT_BACK, wood, color, SeatBackType.TALL));
    ColoredWoodTypeDeferredHolder<Item, SeatBackItem> FANCY_SEAT_BACK   = new ColoredWoodTypeDeferredHolder<>(BCRegistries.ITEMS, "fancy_seat_back",  (wood, color) -> new SeatBackItem(BCBlocks.SEAT_BACK, wood, color, SeatBackType.FANCY));
    RegistryObject<BlockItem>          CLEAR_FANCY_GOLD_LAMP = BCRegistries.ITEMS.register(                    "fancy_gold_lamp",    () -> new BlockItem(BCBlocks.CLEAR_FANCY_GOLD_LAMP.get(), PROPERTIES));
    ColoredDeferredHolder<Item, BlockItem> FANCY_GOLD_LAMP = new ColoredDeferredHolder<>(BCRegistries.ITEMS, "fancy_gold_lamp",    color -> new BlockItem(BCBlocks.FANCY_GOLD_LAMP.get(color), PROPERTIES));
    RegistryObject<BlockItem>          CLEAR_FANCY_IRON_LAMP = BCRegistries.ITEMS.register(                    "fancy_iron_lamp",    () -> new BlockItem(BCBlocks.CLEAR_FANCY_IRON_LAMP.get(), PROPERTIES));
    ColoredDeferredHolder<Item, BlockItem> FANCY_IRON_LAMP = new ColoredDeferredHolder<>(BCRegistries.ITEMS, "fancy_iron_lamp",    color -> new BlockItem(BCBlocks.FANCY_IRON_LAMP.get(color), PROPERTIES));
    RegistryObject<BlockItem>          CLEAR_FANCY_GOLD_LANTERN = BCRegistries.ITEMS.register(                    "fancy_gold_lantern", () -> new BlockItem(BCBlocks.CLEAR_FANCY_GOLD_LANTERN.get(), PROPERTIES));
    ColoredDeferredHolder<Item, BlockItem> FANCY_GOLD_LANTERN = new ColoredDeferredHolder<>(BCRegistries.ITEMS, "fancy_gold_lantern", color -> new BlockItem(BCBlocks.FANCY_GOLD_LANTERN.get(color), PROPERTIES));
    RegistryObject<BlockItem>           SOUL_FANCY_GOLD_LANTERN = BCRegistries.ITEMS.register(               "soul_fancy_gold_lantern", () -> new BlockItem(BCBlocks.SOUL_FANCY_GOLD_LANTERN.get(), PROPERTIES));
    RegistryObject<BlockItem>          CLEAR_FANCY_IRON_LANTERN = BCRegistries.ITEMS.register(                    "fancy_iron_lantern", () -> new BlockItem(BCBlocks.CLEAR_FANCY_IRON_LANTERN.get(), PROPERTIES));
    ColoredDeferredHolder<Item, BlockItem> FANCY_IRON_LANTERN = new ColoredDeferredHolder<>(BCRegistries.ITEMS, "fancy_iron_lantern", color -> new BlockItem(BCBlocks.FANCY_IRON_LANTERN.get(color), PROPERTIES));
    RegistryObject<BlockItem>           SOUL_FANCY_IRON_LANTERN = BCRegistries.ITEMS.register(               "soul_fancy_iron_lantern", () -> new BlockItem(BCBlocks.SOUL_FANCY_IRON_LANTERN.get(), PROPERTIES));
    RegistryObject<BlockItem>          CLEAR_TYPEWRITER = BCRegistries.ITEMS.register(                    "typewriter", () -> new BlockItem(BCBlocks.CLEAR_TYPEWRITER.get(), PROPERTIES));
    ColoredDeferredHolder<Item, BlockItem> TYPEWRITER = new ColoredDeferredHolder<>(BCRegistries.ITEMS, "typewriter", color -> new BlockItem(BCBlocks.TYPEWRITER.get(color), PROPERTIES));
    RegistryObject<ClipboardItem>        CLIPBOARD              = BCRegistries.ITEMS.register("clipboard", ClipboardItem::new);
    RegistryObject<BlockItem>            COOKIE_JAR             = simpleBlockItem(BCBlocks.COOKIE_JAR);
    RegistryObject<BlockItem>            DESK_BELL              = simpleBlockItem(BCBlocks.DESK_BELL);
    RegistryObject<BlockItem>            DINNER_PLATE           = simpleBlockItem(BCBlocks.DINNER_PLATE);
    RegistryObject<DiscRackItem>         DISC_RACK              = item("disc_rack", DiscRackItem::new);
    RegistryObject<DoubleHighBlockItem>  IRON_FANCY_ARMOR_STAND = BCRegistries.ITEMS.register("iron_fancy_armor_stand", () -> new DoubleHighBlockItem(BCBlocks.IRON_FANCY_ARMOR_STAND.get(), PROPERTIES));
    RegistryObject<BlockItem>            GOLD_CHAIN             = simpleBlockItem(BCBlocks.GOLD_CHAIN);
    RegistryObject<BlockItem>            GOLD_LANTERN           = simpleBlockItem(BCBlocks.GOLD_LANTERN);
    RegistryObject<BlockItem>            GOLD_SOUL_LANTERN      = simpleBlockItem(BCBlocks.GOLD_SOUL_LANTERN);
    RegistryObject<BlockItem>            PRINTING_TABLE         = simpleBlockItem(BCBlocks.PRINTING_TABLE);
    RegistryObject<BlockItem>            IRON_PRINTING_TABLE    = simpleBlockItem(BCBlocks.IRON_PRINTING_TABLE);
    RegistryObject<BlockItem>            SWORD_PEDESTAL         = BCRegistries.ITEMS.register("sword_pedestal", () -> new SwordPedestalItem(BCBlocks.SWORD_PEDESTAL.get(), new Item.Properties())); // API-DIFF AD-C2: DyeableLeatherItem item instead of a default DYED_COLOR component
    RegistryObject<BigBookItem>          BIG_BOOK               = BCRegistries.ITEMS.register("big_book", () -> new BigBookItem(false));
    RegistryObject<BigBookItem>          WRITTEN_BIG_BOOK       = BCRegistries.ITEMS.register("written_big_book", () -> new BigBookItem(true));
    RegistryObject<LockAndKeyItem>       LOCK_AND_KEY           = item("lock_and_key", LockAndKeyItem::new);
    RegistryObject<PlumbLineItem>        PLUMB_LINE             = item("plumb_line", PlumbLineItem::new);
    RegistryObject<RedstoneBookItem>     REDSTONE_BOOK          = BCRegistries.ITEMS.register("redstone_book", () -> new RedstoneBookItem(new Item.Properties().stacksTo(1)));
    RegistryObject<SlottedBookItem>      SLOTTED_BOOK           = BCRegistries.ITEMS.register("slotted_book", () -> new SlottedBookItem(new Item.Properties().stacksTo(1)));
    RegistryObject<StockroomCatalogItem> STOCKROOM_CATALOG      = BCRegistries.ITEMS.register("stockroom_catalog", () -> new StockroomCatalogItem(new Item.Properties().stacksTo(1)));
    RegistryObject<TapeMeasureItem>      TAPE_MEASURE           = item("tape_measure", TapeMeasureItem::new);
    RegistryObject<Item>                 TAPE_REEL              = item("tape_reel", Item::new);
    RegistryObject<TypewriterPageItem>   TYPEWRITER_PAGE        = BCRegistries.ITEMS.register("typewriter_page", () -> withDefault(new TypewriterPageItem(new Item.Properties().stacksTo(1)), BCDataComponents.TYPEWRITER_PAGE, TypewriterPage.DEFAULT));
    //TODO Hand Drill
    //TODO Screw Gun
    //TODO Monocle
    //TODO Reading Glasses
    //TODO Tinted Glasses
    //TODO Atlas
    //TODO Drafting Compass
    //TODO Painting Canvas
    //TODO Recipe Book
    // @formatter:on

    /**
     * Registers an item whose properties come from a factory, with fresh properties passed to the factory.
     *
     * @param name    The registry name of the item.
     * @param factory A function of fresh {@link Item.Properties} to the item.
     * @param <I>     The type of the item.
     * @return The registered item.
     */
    static <I extends Item> RegistryObject<I> item(String name, Function<Item.Properties, ? extends I> factory) {
        return BCRegistries.ITEMS.register(name, () -> factory.apply(new Item.Properties()));
    }

    /**
     * Registers a block item with the id of its block, taking the block object as the 1.21 helper did.
     *
     * @param block The block to register the item for.
     * @return The registered item.
     */
    static RegistryObject<BlockItem> simpleBlockItem(RegistryObject<? extends Block> block) {
        return simpleBlockItem(block.getId().getPath(), block, new Item.Properties());
    }

    /**
     * Registers a block item.
     *
     * @param name       The registry name of the item.
     * @param block      The block to register the item for.
     * @param properties The properties of the item.
     * @return The registered item.
     */
    static RegistryObject<BlockItem> simpleBlockItem(String name, RegistryObject<? extends Block> block, Item.Properties properties) {
        return BCRegistries.ITEMS.register(name, () -> new BlockItem(block.get(), properties));
    }

    /**
     * Gives an item a default value for a component, as {@code Item.Properties#component} does in 1.21.
     * The default can only be registered once the item exists, so this runs in the item's supplier.
     *
     * @param item  The item.
     * @param type  The component type.
     * @param value The default value.
     * @param <I>   The type of the item.
     * @param <T>   The type of the component value.
     * @return The given item.
     */
    static <I extends Item, T> I withDefault(I item, Supplier<? extends DataComponentType<T>> type, T value) {
        Components.registerDefault(item, type, value);
        return item;
    }

    /**
     * Helper method to register a {@code WoodTypeDeferredHolder<Item, BlockItem>} for a {@code WoodTypeDeferredHolder<Block, ?>}.
     *
     * @param name  The name of the {@link WoodTypeDeferredHolder}.
     * @param block The {@code WoodTypeDeferredHolder<Block, ?>} to use as a base.
     * @return A {@code WoodTypeDeferredHolder<Item, BlockItem>} that represents the blocks in the given {@code WoodTypeDeferredHolder<Block, ?>}.
     */
    static WoodTypeDeferredHolder<Item, BlockItem> woodenBlock(String name, WoodTypeDeferredHolder<Block, ?> block) {
        return woodenBlock(name, wood -> new BlockItem(block.get(wood), PROPERTIES));
    }

    /**
     * Helper method to register a {@code WoodTypeDeferredHolder<Item, BlockItem>}.
     *
     * @param name    The name of the {@link WoodTypeDeferredHolder}.
     * @param creator A function of {@link BibliocraftWoodType} to {@code T} to pass into the {@link WoodTypeDeferredHolder}.
     * @return A {@code WoodTypeDeferredHolder<Item, BlockItem>} that represents the blocks in the given {@code WoodTypeDeferredHolder<Block, ?>}.
     */
    static <T extends Item> WoodTypeDeferredHolder<Item, T> woodenBlock(String name, Function<BibliocraftWoodType, T> creator) {
        return new WoodTypeDeferredHolder<>(BCRegistries.ITEMS, name, creator);
    }

    /**
     * Empty method, called by {@link BCRegistries#init(net.minecraftforge.eventbus.api.IEventBus)} to classload this class.
     */
    static void init() {
    }
}

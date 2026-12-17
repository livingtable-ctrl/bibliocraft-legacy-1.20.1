package com.github.minecraftschurlimods.bibliocraft.init;

import com.github.minecraftschurlimods.bibliocraft.content.bigbook.BigBookContent;
import com.github.minecraftschurlimods.bibliocraft.content.bigbook.WrittenBigBookContent;
import com.github.minecraftschurlimods.bibliocraft.content.clipboard.ClipboardContent;
import com.github.minecraftschurlimods.bibliocraft.content.stockroomcatalog.StockroomCatalogContent;
import com.github.minecraftschurlimods.bibliocraft.content.tapemeasure.StoredPosition;
import com.github.minecraftschurlimods.bibliocraft.content.typewriter.TypewriterPage;
import com.mojang.serialization.Codec;
import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import io.github.livingtablectrl.seamkit.component.Components;
import io.github.livingtablectrl.seamkit.component.DataComponentType;
import io.github.livingtablectrl.seamkit.codec.RegistryFriendlyByteBuf;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;

import java.util.function.Supplier;

public interface BCDataComponents {
    // @formatter:off
    Supplier<DataComponentType<BigBookContent>>          BIG_BOOK_CONTENT          = register("big_book_content",          BigBookContent.CODEC,          BigBookContent.STREAM_CODEC);
    Supplier<DataComponentType<ClipboardContent>>        CLIPBOARD_CONTENT         = register("clipboard_content",         ClipboardContent.CODEC,        ClipboardContent.STREAM_CODEC);
    Supplier<DataComponentType<StockroomCatalogContent>> STOCKROOM_CATALOG_CONTENT = register("stockroom_catalog_content", StockroomCatalogContent.CODEC, StockroomCatalogContent.STREAM_CODEC);
    Supplier<DataComponentType<StoredPosition>>          STORED_POSITION           = register("stored_position",           StoredPosition.CODEC,          StoredPosition.STREAM_CODEC);
    Supplier<DataComponentType<TypewriterPage>>          TYPEWRITER_PAGE           = register("typewriter_page",           TypewriterPage.CODEC,          TypewriterPage.STREAM_CODEC);
    Supplier<DataComponentType<WrittenBigBookContent>>   WRITTEN_BIG_BOOK_CONTENT  = register("written_big_book_content",  WrittenBigBookContent.CODEC,   WrittenBigBookContent.STREAM_CODEC);
    // @formatter:on

    /**
     * Registers a new data component type.
     *
     * @param name        The name of the data component type.
     * @param codec       The codec to use for serializing.
     * @param streamCodec The stream codec to use for syncing.
     * @param <T>         The generic type of the data component.
     * @return The supplier for the registered data component type.
     */
    static <T> Supplier<DataComponentType<T>> register(String name, Codec<T> codec, StreamCodec<? super RegistryFriendlyByteBuf, T> streamCodec) {
        // API-DIFF AD-C2: a data component type is registered through `Components.register(id, builder)`, which has no game registry and returns the type itself.
        DataComponentType<T> type = Components.register(BCUtil.bcLoc(name), builder -> builder.persistent(codec).networkSynchronized(streamCodec));
        return () -> type;
    }

    /**
     * Empty method, called by {@link BCRegistries#init(net.minecraftforge.eventbus.api.IEventBus)} to classload this class.
     */
    static void init() {
    }
}

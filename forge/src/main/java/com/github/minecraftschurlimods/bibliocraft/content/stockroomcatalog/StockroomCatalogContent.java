package com.github.minecraftschurlimods.bibliocraft.content.stockroomcatalog;

import com.mojang.serialization.Codec;
import com.mojang.serialization.codecs.RecordCodecBuilder;
import net.minecraft.core.GlobalPos;
import net.minecraft.network.FriendlyByteBuf;
import io.github.livingtablectrl.seamkit.codec.ByteBufCodecs;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;

import java.util.ArrayList;
import java.util.List;
import io.github.livingtablectrl.seamkit.codec.SeamCodecs;

public record StockroomCatalogContent(List<GlobalPos> positions) {
    public static final Codec<StockroomCatalogContent> CODEC = RecordCodecBuilder.create(inst -> inst.group(
            GlobalPos.CODEC.listOf().fieldOf("positions").forGetter(StockroomCatalogContent::positions)
    ).apply(inst, StockroomCatalogContent::new));
    public static final StreamCodec<FriendlyByteBuf, StockroomCatalogContent> STREAM_CODEC = StreamCodec.composite(
            SeamCodecs.GLOBAL_POS.apply(ByteBufCodecs.list()), StockroomCatalogContent::positions,
            StockroomCatalogContent::new);
    public static final StockroomCatalogContent DEFAULT = new StockroomCatalogContent(List.of());

    public StockroomCatalogContent add(GlobalPos pos) {
        List<GlobalPos> list = new ArrayList<>(positions);
        list.add(pos);
        return new StockroomCatalogContent(list);
    }

    public StockroomCatalogContent remove(GlobalPos pos) {
        List<GlobalPos> list = new ArrayList<>(positions);
        list.remove(pos);
        return new StockroomCatalogContent(list);
    }
}

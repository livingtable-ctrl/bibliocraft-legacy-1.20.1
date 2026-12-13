package com.github.minecraftschurlimods.bibliocraft.content.stockroomcatalog;

import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import com.github.minecraftschurlimods.bibliocraft.util.ClientUtil;
import net.minecraft.core.BlockPos;
import io.github.livingtablectrl.seamkit.codec.RegistryFriendlyByteBuf;
import io.github.livingtablectrl.seamkit.codec.ByteBufCodecs;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;
import io.github.livingtablectrl.seamkit.network.CustomPacketPayload;
import io.github.livingtablectrl.seamkit.network.IPayloadContext;

import java.util.List;
import io.github.livingtablectrl.seamkit.codec.SeamCodecs;

public record StockroomCatalogListPacket(List<BlockPos> containers, List<StockroomCatalogItemEntry> items) implements CustomPacketPayload {
    public static final Type<StockroomCatalogListPacket> TYPE = new Type<>(BCUtil.bcLoc("stockroom_catalog_list"));
    public static final StreamCodec<RegistryFriendlyByteBuf, StockroomCatalogListPacket> STREAM_CODEC = StreamCodec.composite(
            SeamCodecs.BLOCK_POS.apply(ByteBufCodecs.list()), StockroomCatalogListPacket::containers,
            StockroomCatalogItemEntry.STREAM_CODEC.apply(ByteBufCodecs.list()), StockroomCatalogListPacket::items,
            StockroomCatalogListPacket::new);

    @SuppressWarnings("unused")
    public void handle(IPayloadContext context) {
        ClientUtil.setStockroomCatalogList(this);
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}

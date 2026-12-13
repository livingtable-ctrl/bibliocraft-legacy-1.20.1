package com.github.minecraftschurlimods.bibliocraft.content.fancysign;

import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import net.minecraft.core.BlockPos;
import io.github.livingtablectrl.seamkit.codec.RegistryFriendlyByteBuf;
import io.github.livingtablectrl.seamkit.codec.ByteBufCodecs;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;
import io.github.livingtablectrl.seamkit.network.CustomPacketPayload;
import io.github.livingtablectrl.seamkit.network.IPayloadContext;
import io.github.livingtablectrl.seamkit.codec.SeamCodecs;

public record FancySignSyncPacket(FancySignContent list, BlockPos pos, boolean back) implements CustomPacketPayload {
    public static final Type<FancySignSyncPacket> TYPE = new Type<>(BCUtil.bcLoc("fancy_sign_sync"));
    public static final StreamCodec<RegistryFriendlyByteBuf, FancySignSyncPacket> STREAM_CODEC = StreamCodec.composite(
            FancySignContent.STREAM_CODEC, FancySignSyncPacket::list,
            SeamCodecs.BLOCK_POS, FancySignSyncPacket::pos,
            ByteBufCodecs.BOOL, FancySignSyncPacket::back,
            FancySignSyncPacket::new);

    public void handle(IPayloadContext context) {
        if (!(context.player().level().getBlockEntity(pos) instanceof FancySignBlockEntity sign)) return;
        if (back) {
            sign.setBackContent(list);
        } else {
            sign.setFrontContent(list);
        }
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}

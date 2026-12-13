package com.github.minecraftschurlimods.bibliocraft.content.bigbook;

import com.github.minecraftschurlimods.bibliocraft.init.BCDataComponents;
import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import com.github.minecraftschurlimods.bibliocraft.util.CodecUtil;
import io.github.livingtablectrl.seamkit.codec.RegistryFriendlyByteBuf;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;
import io.github.livingtablectrl.seamkit.network.CustomPacketPayload;
import net.minecraft.world.InteractionHand;
import io.github.livingtablectrl.seamkit.network.IPayloadContext;

public record BigBookSyncPacket(BigBookContent content, InteractionHand hand) implements CustomPacketPayload {
    public static final Type<BigBookSyncPacket> TYPE = new Type<>(BCUtil.bcLoc("big_book_sync"));
    public static final StreamCodec<RegistryFriendlyByteBuf, BigBookSyncPacket> STREAM_CODEC = StreamCodec.composite(
            BigBookContent.STREAM_CODEC, BigBookSyncPacket::content,
            CodecUtil.INTERACTION_HAND_STREAM_CODEC, BigBookSyncPacket::hand,
            BigBookSyncPacket::new);

    public void handle(IPayloadContext context) {
        context.player().getItemInHand(hand).set(BCDataComponents.BIG_BOOK_CONTENT, content);
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}

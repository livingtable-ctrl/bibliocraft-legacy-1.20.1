package com.github.minecraftschurlimods.bibliocraft.util.lectern;

import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import io.netty.buffer.ByteBuf;
import net.minecraft.core.BlockPos;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;
import io.github.livingtablectrl.seamkit.network.CustomPacketPayload;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.LecternBlock;
import io.github.livingtablectrl.seamkit.network.IPayloadContext;
import io.github.livingtablectrl.seamkit.codec.SeamCodecs;

public record TakeLecternBookPacket(BlockPos pos) implements CustomPacketPayload {
    public static final Type<TakeLecternBookPacket> TYPE = new Type<>(BCUtil.bcLoc("take_lectern_book"));
    public static final StreamCodec<ByteBuf, TakeLecternBookPacket> STREAM_CODEC = StreamCodec.composite(
            SeamCodecs.BLOCK_POS, TakeLecternBookPacket::pos,
            TakeLecternBookPacket::new);

    public void handle(IPayloadContext context) {
        Player player = context.player();
        Level level = player.level();
        if (level.getBlockState(pos).getValue(LecternBlock.HAS_BOOK)) {
            LecternUtil.takeLecternBook(player, level, pos);
        }
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}

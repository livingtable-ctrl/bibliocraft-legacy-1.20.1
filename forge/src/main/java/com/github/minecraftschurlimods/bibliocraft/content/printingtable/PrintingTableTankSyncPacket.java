package com.github.minecraftschurlimods.bibliocraft.content.printingtable;

import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.Registries;
import io.github.livingtablectrl.seamkit.codec.RegistryFriendlyByteBuf;
import io.github.livingtablectrl.seamkit.codec.ByteBufCodecs;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;
import io.github.livingtablectrl.seamkit.network.CustomPacketPayload;
import net.minecraft.world.level.material.Fluid;
import io.github.livingtablectrl.seamkit.network.IPayloadContext;
import io.github.livingtablectrl.seamkit.codec.SeamCodecs;

public record PrintingTableTankSyncPacket(BlockPos pos, Fluid fluid, int amount) implements CustomPacketPayload {
    public static final Type<PrintingTableTankSyncPacket> TYPE = new Type<>(BCUtil.bcLoc("printing_table_tank_sync"));
    public static final StreamCodec<RegistryFriendlyByteBuf, PrintingTableTankSyncPacket> STREAM_CODEC = StreamCodec.composite(
            SeamCodecs.BLOCK_POS, PrintingTableTankSyncPacket::pos,
            ByteBufCodecs.registry(Registries.FLUID), PrintingTableTankSyncPacket::fluid,
            ByteBufCodecs.INT, PrintingTableTankSyncPacket::amount,
            PrintingTableTankSyncPacket::new);

    public void handle(IPayloadContext context) {
        if (context.player().level().getBlockEntity(pos) instanceof PrintingTableBlockEntity printingTable) {
            printingTable.getFluidCapability().update(this);
        }
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}

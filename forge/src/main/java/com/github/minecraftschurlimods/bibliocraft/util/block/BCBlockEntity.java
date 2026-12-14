package com.github.minecraftschurlimods.bibliocraft.util.block;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.game.ClientGamePacketListener;
import net.minecraft.network.protocol.game.ClientboundBlockEntityDataPacket;
import net.minecraft.world.Container;
import net.minecraft.world.LockCode;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.Vec3;
import net.minecraftforge.common.capabilities.Capability;
import net.minecraftforge.common.capabilities.ForgeCapabilities;
import net.minecraftforge.common.util.LazyOptional;
import net.minecraftforge.items.IItemHandler;
import org.jetbrains.annotations.Nullable;

/**
 * Abstract superclass for all block entities in this mod.
 */
public abstract class BCBlockEntity extends BlockEntity implements Container {
    private static final String ITEMS_TAG = "items";
    protected final BCItemHandler items;
    private LockCode lockKey = LockCode.NO_LOCK;
    /** One cached item handler capability per side (index 6 is the null side), see {@link #getCapability}. */
    private final LazyOptional<?>[] itemCaps = new LazyOptional<?>[7];

    /**
     * @param type          The {@link BlockEntityType} to use.
     * @param containerSize The size of the container.
     * @param pos           The position of this BE.
     * @param state         The state of this BE.
     */
    public BCBlockEntity(BlockEntityType<?> type, int containerSize, BlockPos pos, BlockState state) {
        super(type, pos, state);
        items = new BCItemHandler(containerSize, this);
    }

    public LockCode getLockKey() {
        return lockKey;
    }

    public void setLockKey(LockCode lockKey) {
        this.lockKey = lockKey;
        setChanged();
        level().sendBlockUpdated(worldPosition, getBlockState(), getBlockState(), Block.UPDATE_ALL);
    }

    @Override
    public int getContainerSize() {
        return items.getSlots();
    }

    @Override
    public boolean isEmpty() {
        for (int i = 0; i < getContainerSize(); i++) {
            if (!items.getStackInSlot(i).isEmpty()) return false;
        }
        return true;
    }

    @Override
    public ItemStack getItem(int slot) {
        return slot < getContainerSize() ? items.getStackInSlot(slot) : ItemStack.EMPTY;
    }

    @Override
    public ItemStack removeItem(int slot, int count) {
        return slot < getContainerSize() ? items.getStackInSlot(slot).split(count) : ItemStack.EMPTY;
    }

    @Override
    public ItemStack removeItemNoUpdate(int slot) {
        if (slot < getContainerSize()) {
            ItemStack stack = items.getStackInSlot(slot);
            items.setStackInSlot(slot, ItemStack.EMPTY);
            return stack;
        }
        return ItemStack.EMPTY;
    }

    @Override
    public void setItem(int slot, ItemStack stack) {
        if (slot < getContainerSize()) {
            items.setStackInSlot(slot, stack);
        }
    }

    @Override
    public boolean stillValid(Player player) {
        BlockPos pos = getBlockPos();
        return level().getBlockEntity(pos) == this && player.distanceToSqr(Vec3.atCenterOf(pos)) <= 64;
    }

    @Override
    public void clearContent() {
        for (int i = 0; i < getContainerSize(); i++) {
            items.setStackInSlot(i, ItemStack.EMPTY);
        }
    }

    @Override
    public void load(CompoundTag tag) { // API-DIFF AD-S2
        super.load(tag);
        lockKey = LockCode.fromTag(tag);
        if (tag.contains(ITEMS_TAG)) {
            items.deserializeNBT(tag.getCompound(ITEMS_TAG)); // API-DIFF AD-S5
        }
        requestModelDataUpdate();
    }

    @Override
    protected void saveAdditional(CompoundTag tag) { // API-DIFF AD-S2
        super.saveAdditional(tag);
        lockKey.addToTag(tag);
        tag.put(ITEMS_TAG, items.serializeNBT()); // API-DIFF AD-S5
    }

    @Override
    @Nullable
    public Packet<ClientGamePacketListener> getUpdatePacket() {
        return ClientboundBlockEntityDataPacket.create(this);
    }

    @Override
    public CompoundTag getUpdateTag() { // API-DIFF AD-S3
        CompoundTag tag = super.getUpdateTag();
        saveAdditional(tag);
        return tag;
    }

    @Nullable
    public IItemHandler getItemHandler(@Nullable Direction side) { // API-DIFF AD-L3: upstream name is the 1.21 one, see port/notes/T9/api-contract.md
        return items;
    }

    /**
     * Upstream registers the item handler capability for every block entity type but the printing table. A subclass
     * that upstream leaves unregistered overrides this to return false. // API-DIFF AD-L3
     *
     * @return Whether {@link #getCapability} hands out the item handler.
     */
    protected boolean exposesItemCapability() {
        return true;
    }

    // API-DIFF AD-L3: NeoForge's RegisterCapabilitiesEvent becomes Forge's getCapability, cached per side
    @Override
    public <T> LazyOptional<T> getCapability(Capability<T> cap, @Nullable Direction side) {
        if (cap == ForgeCapabilities.ITEM_HANDLER && exposesItemCapability() && !isRemoved()) {
            int index = side == null ? 6 : side.ordinal();
            LazyOptional<?> cached = itemCaps[index];
            if (cached == null) {
                IItemHandler handler = getItemHandler(side);
                cached = handler == null ? LazyOptional.empty() : LazyOptional.of(() -> handler);
                itemCaps[index] = cached;
            }
            return cached.cast();
        }
        return super.getCapability(cap, side);
    }

    @Override
    public void invalidateCaps() {
        super.invalidateCaps();
        for (int i = 0; i < itemCaps.length; i++) {
            if (itemCaps[i] != null) {
                if (itemCaps[i] != LazyOptional.empty()) itemCaps[i].invalidate(); // never the shared empty singleton
                itemCaps[i] = null;
            }
        }
    }

    public Level level() {
        return level;
    }
}

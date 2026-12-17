package com.github.minecraftschurlimods.bibliocraft.util.block;

import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import net.minecraft.core.BlockPos;
import io.github.livingtablectrl.seamkit.component.Components;
import io.github.livingtablectrl.seamkit.component.DataComponents;
import net.minecraft.world.Container;
import net.minecraft.world.Containers;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.MenuProvider;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.EntityBlock;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.material.PushReaction;
import net.minecraft.world.phys.BlockHitResult;
import org.jetbrains.annotations.Nullable;

/**
 * Abstract superclass for non-rotatable entity blocks in this mod.
 */
@SuppressWarnings({"DuplicatedCode"})
public abstract class BCEntityBlock extends BCWaterloggedBlock implements EntityBlock {
    public BCEntityBlock(Properties properties) {
        super(properties);
    }

    @Override
    public PushReaction getPistonPushReaction(BlockState state) {
        return PushReaction.BLOCK;
    }

    @Override
    public void setPlacedBy(Level level, BlockPos pos, BlockState state, @Nullable LivingEntity entity, ItemStack stack) {
        super.setPlacedBy(level, pos, state, entity, stack);
        if (level.getBlockEntity(pos) instanceof BCMenuBlockEntity blockEntity && Components.has(stack, DataComponents.CUSTOM_NAME)) {
            blockEntity.setCustomName(stack.getHoverName());
        }
    }

    @Override
    public void onRemove(BlockState state, Level level, BlockPos pos, BlockState newState, boolean flag) {
        if (!state.is(newState.getBlock())) {
            BlockEntity blockentity = level.getBlockEntity(pos);
            if (blockentity instanceof Container container) {
                Containers.dropContents(level, pos, container);
                level.updateNeighbourForOutputSignal(pos, this);
            }
            super.onRemove(state, level, pos, newState, flag);
        }
    }

    /**
     * The two phases of 1.21's interaction, in the order of its ServerPlayerGameMode: useItemOn for either hand, then, when that
     * passes to the default and the hand is the main hand, useWithoutItem. Subclasses override the two phases (the use overloads that take a stack, or no hand), never this method.
     */
    @Override
    public final InteractionResult use(BlockState state, Level level, BlockPos pos, Player player, InteractionHand hand, BlockHitResult hit) { // API-DIFF AD-I1
        InteractionResult result = use(player.getItemInHand(hand), state, level, pos, player, hand, hit);
        if (result != InteractionResult.PASS) return result; // PASS stands for 1.21's PASS_TO_DEFAULT_BLOCK_INTERACTION
        if (hand != InteractionHand.MAIN_HAND) return InteractionResult.PASS; // 1.21 calls useWithoutItem for the main hand only
        return use(state, level, pos, player, hit);
    }

    /**
     * First phase (1.21's useItemOn): the interaction with the stack in the given hand.
     *
     * @return PASS for 1.21's PASS_TO_DEFAULT_BLOCK_INTERACTION (the default is {@link #use(BlockState, Level, BlockPos, Player, BlockHitResult)}), otherwise the result.
     */
    protected InteractionResult use(ItemStack stack, BlockState state, Level level, BlockPos pos, Player player, InteractionHand hand, BlockHitResult hit) { // API-DIFF AD-I1
        return InteractionResult.PASS;
    }

    /**
     * Second phase (1.21's useWithoutItem): the interaction without regard to the stack; opens the menu.
     */
    protected InteractionResult use(BlockState state, Level level, BlockPos pos, Player player, BlockHitResult hit) { // API-DIFF AD-I1
        if (player.isSecondaryUseActive()) return InteractionResult.PASS;
        BCUtil.openBEMenu(player, level, pos);
        return InteractionResult.SUCCESS;
    }

    @Override
    public boolean triggerEvent(BlockState state, Level level, BlockPos pos, int id, int param) {
        super.triggerEvent(state, level, pos, id, param);
        BlockEntity blockentity = level.getBlockEntity(pos);
        return blockentity != null && blockentity.triggerEvent(id, param);
    }

    @Override
    @Nullable
    public MenuProvider getMenuProvider(BlockState state, Level level, BlockPos pos) {
        BlockEntity blockentity = level.getBlockEntity(pos);
        return blockentity instanceof MenuProvider ? (MenuProvider) blockentity : null;
    }
}

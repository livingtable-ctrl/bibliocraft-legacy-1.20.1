package com.github.minecraftschurlimods.bibliocraft.init.item;

import net.minecraft.network.chat.Component;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.DyeColor;
import net.minecraft.world.item.DyeableLeatherItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.TooltipFlag;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import org.jetbrains.annotations.Nullable;

import java.util.List;

/**
 * API-DIFF AD-C2: the 1.21 default {@code DYED_COLOR} item component is carried by this item's {@link DyeableLeatherItem} behavior on 1.20.1.
 * An undyed stack is the default (green) colour and carries no colour tag, like a 1.21 stack whose component equals the default.
 */
public class SwordPedestalItem extends BlockItem implements DyeableLeatherItem {
    /**
     * The default colour with its opaque alpha byte, {@code 0xFF5E7C16}, like 1.21.1's {@code SwordPedestalBlock.DEFAULT_COLOR} (ruling R6-3). The name is kept for the other tasks that read it.
     * An undyed stack carries no colour tag and reads this value; colours are compared exactly, alpha byte included, never masked.
     */
    public static final int DEFAULT_RGB = argb(DyeColor.GREEN);

    public SwordPedestalItem(Block block, Properties properties) {
        super(block, properties);
    }

    /**
     * The one conversion from a dye colour to an RGB int, shared by every place that builds or matches a pedestal stack.
     * API-DIFF AD-G10: 1.20.1 keeps the colour only as three floats; each channel is rounded back to its 0-255 value.
     */
    public static int rgb(DyeColor color) {
        float[] diffuse = color.getTextureDiffuseColors();
        return Math.round(diffuse[0] * 255F) << 16 | Math.round(diffuse[1] * 255F) << 8 | Math.round(diffuse[2] * 255F);
    }

    /**
     * {@link #rgb(DyeColor)} with the opaque alpha byte 1.21.1 dye colours carry, for stacks Bibliocraft makes itself (ruling R6-2).
     */
    public static int argb(DyeColor color) {
        return 0xFF000000 | rgb(color);
    }

    /**
     * The text of the advanced tooltip's colour line for an undyed pedestal. 1.21.1 dye colours carry an opaque alpha byte, so the line reads
     * {@code #FF5E7C16} there (ruling R5-37). A dyed pedestal keeps the alpha byte of its stored colour: vanilla prints {@code #%06X} of the int, so pedestals Bibliocraft makes (stored with {@link #argb(DyeColor)}) read {@code #FFRRGGBB} and grid-dyed ones {@code #RRGGBB}, as on 1.21.1 (ruling R6-2).
     *
     * @param rgb The colour as a plain RGB int.
     * @return The colour as {@code #AARRGGBB} with an opaque alpha.
     */
    public static String colorText(int rgb) {
        return String.format(java.util.Locale.ROOT, "#%08X", 0xFF000000 | rgb);
    }

    @Override
    public boolean hasCustomColor(ItemStack stack) {
        return true;
    }

    @Override
    public int getColor(ItemStack stack) {
        var display = stack.getTagElement(TAG_DISPLAY);
        return display != null && display.contains(TAG_COLOR, 99) ? display.getInt(TAG_COLOR) : DEFAULT_RGB;
    }

    @Override
    public void appendHoverText(ItemStack stack, @Nullable Level level, List<Component> tooltip, TooltipFlag flag) {
        super.appendHoverText(stack, level, tooltip, flag);
        var display = stack.getTagElement(TAG_DISPLAY);
        boolean hidden = stack.hasTag() && (stack.getTag().getInt("HideFlags") & ItemStack.TooltipPart.DYE.getMask()) != 0; // vanilla's own check for a dyed stack
        if (!hidden && (display == null || !display.contains(TAG_COLOR, 99))) {
            // 1.21 shows this line for every pedestal because the default component is always present.
            if (flag.isAdvanced()) {
                tooltip.add(Component.translatable("item.color", colorText(DEFAULT_RGB)).withStyle(net.minecraft.ChatFormatting.GRAY));
            } else {
                tooltip.add(Component.translatable("item.dyed").withStyle(net.minecraft.ChatFormatting.GRAY, net.minecraft.ChatFormatting.ITALIC));
            }
        }
    }
}
